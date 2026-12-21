
create schema events;
revoke all on schema events from public,anon,authenticated,tpc_photo_worker;
create table events.event (
 id uuid primary key default gen_random_uuid(),
 creator uuid not null references public.members(id),
 operation uuid not null,
 revision bigint not null default 0,
 title text not null check(length(title) between 1 and 120),
 kind text not null check(kind in ('workshop','photowalk','other')),
 description text not null check(length(description) between 1 and 4000),
 venue text not null check(length(venue) between 1 and 300),
 schedule text not null check(length(schedule) between 1 and 3000),
 poster uuid references public.photo_posts(id) on delete set null,
 opens timestamptz not null check(isfinite(opens)),
 deadline timestamptz not null check(isfinite(deadline)),
 starts timestamptz not null check(isfinite(starts)),
 ends timestamptz not null check(isfinite(ends)),
 capacity integer not null check(capacity between 1 and 500),
 stage text not null default 'draft' check(stage in ('draft','scheduled','cancelled','archived')),
 check(opens<deadline and deadline<=starts and starts<ends),
 unique(creator,operation)
);
create index event_calendar on events.event(stage,starts,id);
create table events.registration (
 event uuid not null references events.event(id),
 member uuid not null references public.members(id),
 status text not null check(status in ('confirmed','waitlisted','cancelled')),
 queue_id bigint generated always as identity,
 queued_at timestamptz not null default clock_timestamp(),
 attendance text not null default 'pending' check(attendance in ('pending','present','absent')),
 primary key(event,member),
 check(status='confirmed' or attendance='pending')
);
create index event_queue on events.registration(event,status,queue_id);
create index event_history on events.registration(member,event);
create table events.audit (
 id bigint generated always as identity primary key,
 event uuid not null references events.event(id),
 actor uuid not null references public.members(id),
 action text not null,
 member uuid references public.members(id),
 created timestamptz not null default clock_timestamp()
);
create index event_audit on events.audit(event,id desc);
alter table events.event enable row level security;
alter table events.registration enable row level security;
alter table events.audit enable row level security;
revoke all on all tables in schema events from public,anon,authenticated,tpc_photo_worker;

create function events.poster_image(post_id uuid) returns uuid
language sql stable set search_path='' as $$
 select i.id from public.photo_posts p join public.photo_images i on i.post_id=p.id
 where p.id=post_id and p.feature_consent and internal.photo_visible(p,null,true) and i.ready
 order by i.position limit 1
$$;

create function events.audit_event(event_id uuid,viewer uuid,operation_name text,participant uuid default null)
returns void language sql set search_path='' as $$
 insert into events.audit(event,actor,action,member) values(event_id,viewer,operation_name,participant)
$$;

-- All registration, capacity and lifecycle decisions use the same event write lock.
create function events.promote(event_id uuid,viewer uuid) returns void
language plpgsql set search_path='' as $$
declare capacity_left integer; promoted record;
begin
 select e.capacity-(select count(*) from events.registration r where r.event=e.id and r.status='confirmed')
 into capacity_left from events.event e where e.id=event_id and e.stage='scheduled' and clock_timestamp()<e.starts;
 if capacity_left is null or capacity_left<=0 then return; end if;
 for promoted in
   update events.registration r set status='confirmed'
    where r.event=event_id and r.member in (
     select q.member from events.registration q where q.event=event_id and q.status='waitlisted'
       and internal.active_member(q.member) order by q.queue_id limit capacity_left)
   returning r.member
 loop
   perform events.audit_event(event_id,viewer,'promoted',promoted.member);
 end loop;
end $$;

create function public.event_apply(event_id uuid, action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); e events.event; participant uuid;
 previous events.registration; new_status text; poster_id uuid; requested_capacity integer;
begin
 if action not in ('register','withdraw') and not internal.is_admin() then raise insufficient_privilege; end if;
 if action='create' then
   poster_id:=nullif(payload->>'poster','')::uuid;
   if poster_id is not null and events.poster_image(poster_id) is null then raise check_violation using message='Poster must be public and consented'; end if;
   insert into events.event(creator,operation,title,kind,description,venue,schedule,poster,opens,deadline,starts,ends,capacity)
   values(viewer,(payload->>'operation')::uuid,btrim(payload->>'title'),payload->>'kind',btrim(payload->>'description'),
     btrim(payload->>'venue'),btrim(payload->>'schedule'),poster_id,(payload->>'opens')::timestamptz,
     (payload->>'deadline')::timestamptz,(payload->>'starts')::timestamptz,(payload->>'ends')::timestamptz,(payload->>'capacity')::integer)
   on conflict(creator,operation) do nothing returning * into e;
   if found then perform events.audit_event(e.id,viewer,'created');
   else select * into e from events.event where creator=viewer and operation=(payload->>'operation')::uuid;
   end if;
   return jsonb_build_object('id',e.id,'stage',e.stage);
 end if;
 update events.event v set revision=v.revision+1 where v.id=event_id returning * into e;
 if not found then raise insufficient_privilege; end if;
 if viewer is distinct from internal.actor() or (action not in ('register','withdraw') and not internal.is_admin()) then raise insufficient_privilege; end if;
 if action='edit' then
   if e.stage not in ('draft','scheduled') or (e.stage='scheduled' and clock_timestamp()>=e.starts) then raise check_violation; end if;
   if (payload->>'revision')::bigint is distinct from e.revision-1 then raise unique_violation; end if;
   requested_capacity:=(payload->>'capacity')::integer;
   if requested_capacity<(select count(*) from events.registration where event=e.id and status='confirmed') then
     raise check_violation using message='Capacity cannot be below confirmed registrations';
   end if;
   poster_id:=nullif(payload->>'poster','')::uuid;
   if poster_id is not null and poster_id is distinct from e.poster and events.poster_image(poster_id) is null then raise check_violation using message='Poster must be public and consented'; end if;
   if e.stage='scheduled' and (payload->>'starts')::timestamptz<=clock_timestamp() then raise check_violation; end if;
   update events.event set title=btrim(payload->>'title'),kind=payload->>'kind',description=btrim(payload->>'description'),
    venue=btrim(payload->>'venue'),schedule=btrim(payload->>'schedule'),poster=poster_id,
    opens=(payload->>'opens')::timestamptz,deadline=(payload->>'deadline')::timestamptz,starts=(payload->>'starts')::timestamptz,
    ends=(payload->>'ends')::timestamptz,capacity=requested_capacity where id=e.id;
   perform events.promote(e.id,viewer);
 elsif action='schedule' then
   if e.stage='scheduled' then return jsonb_build_object('id',e.id,'stage',e.stage); end if;
   if e.stage<>'draft' or e.starts<=clock_timestamp() or e.deadline<=clock_timestamp() then raise check_violation; end if;
   update events.event set stage='scheduled' where id=e.id;
 elsif action='cancel' then
   if e.stage='cancelled' then return jsonb_build_object('id',e.id,'stage',e.stage); end if;
   if e.stage not in ('draft','scheduled') or (e.stage='scheduled' and e.starts<=clock_timestamp()) then raise check_violation; end if;
   update events.event set stage='cancelled' where id=e.id;
   update events.registration set status='cancelled',attendance='pending' where event=e.id and status<>'cancelled';
 elsif action='archive' then
   if e.stage='archived' then return jsonb_build_object('id',e.id,'stage',e.stage); end if;
   if e.stage<>'cancelled' and not(e.stage='scheduled' and e.ends<=clock_timestamp()) then raise check_violation; end if;
   update events.event set stage='archived' where id=e.id;
 elsif action='register' then
   select * into previous from events.registration where event=e.id and member=viewer;
   if previous.status in ('confirmed','waitlisted') then return jsonb_build_object('status',previous.status); end if;
   if e.stage<>'scheduled' or clock_timestamp()<e.opens or clock_timestamp()>=e.deadline then raise check_violation using message='Registration is closed'; end if;
   if not exists(select 1 from events.registration where event=e.id and member=viewer)
      and (select count(*) from events.registration where event=e.id)>=5000 then raise program_limit_exceeded; end if;
   perform events.promote(e.id,viewer);
   new_status:=case when (select count(*) from events.registration where event=e.id and status='confirmed')<e.capacity
                     then 'confirmed' else 'waitlisted' end;
   insert into events.registration(event,member,status) values(e.id,viewer,new_status)
    on conflict(event,member) do update set status=excluded.status,queued_at=excluded.queued_at,queue_id=excluded.queue_id,attendance='pending';
   perform events.audit_event(e.id,viewer,'registered',viewer);
   return jsonb_build_object('status',new_status);
 elsif action in ('withdraw','remove') then
   participant:=case when action='withdraw' then viewer else (payload->>'member')::uuid end;
   select * into previous from events.registration where event=e.id and member=participant;
   if not found then raise insufficient_privilege; end if;
   if previous.status='cancelled' then return jsonb_build_object('status','cancelled'); end if;
   if e.stage<>'scheduled' or e.starts<=clock_timestamp() then raise check_violation using message='Cancellation is closed'; end if;
   update events.registration set status='cancelled',attendance='pending' where event=e.id and member=participant;
   perform events.audit_event(e.id,viewer,action,participant);
   perform events.promote(e.id,viewer);
   return jsonb_build_object('status','cancelled');
 elsif action='attendance' then
   participant:=(payload->>'member')::uuid;
   if e.stage<>'scheduled' or clock_timestamp()<e.starts then raise check_violation; end if;
   update events.registration set attendance=payload->>'attendance' where event=e.id and member=participant and status='confirmed';
   if not found then raise insufficient_privilege; end if;
   perform events.audit_event(e.id,viewer,'attendance:'||(payload->>'attendance'),participant);
   return jsonb_build_object('status','saved');
 else raise invalid_parameter_value;
 end if;
 perform events.audit_event(e.id,viewer,action);
 return (select jsonb_build_object('id',id,'stage',stage) from events.event where id=e.id);
end $$;

create function events.summary(e events.event,viewer uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',e.id,'title',e.title,'kind',e.kind,'description',e.description,'venue',e.venue,
 'schedule',e.schedule,'poster_image',events.poster_image(e.poster),'opens',e.opens,'deadline',e.deadline,'starts',e.starts,'ends',e.ends,
 'capacity',e.capacity,'stage',e.stage,'remaining',greatest(0,e.capacity-(select count(*) from events.registration r where r.event=e.id and r.status='confirmed')),
 'can_register',viewer is not null and e.stage='scheduled' and statement_timestamp()>=e.opens and statement_timestamp()<e.deadline,
 'can_withdraw',viewer is not null and e.stage='scheduled' and statement_timestamp()<e.starts,
 'mine',(select jsonb_build_object('status',r.status,'attendance',r.attendance,
  'position',case when r.status='waitlisted' then (select count(*) from events.registration w where w.event=e.id
    and w.status='waitlisted' and w.queue_id<=r.queue_id and internal.active_member(w.member)) end)
  from events.registration r where r.event=e.id and r.member=viewer))
$$;

create function public.event_view(scope text,event_id uuid default null,page integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid:=internal.actor(); e events.event; result jsonb;
begin
 if scope is null or scope not in ('public','student','admin') or page is null or page not between 0 and 10000 then raise invalid_parameter_value; end if;
 if (scope='student' and viewer is null) or (scope='admin' and not internal.is_admin()) then raise insufficient_privilege; end if;
 if scope='public' then viewer:=null; end if;
 if event_id is null then
   return (select coalesce(jsonb_agg(summary order by sort_group,starts,id),'[]') from (
    select events.summary(v,viewer) summary,v.starts,v.id,
      case when v.stage='scheduled' and v.starts>=statement_timestamp() then 0 else 1 end sort_group
    from events.event v where scope='admin'
     or (v.stage='scheduled' and v.ends>=statement_timestamp())
     or (scope='student' and exists(select 1 from events.registration r where r.event=v.id and r.member=viewer))
    order by sort_group,v.starts,v.id limit 21 offset page*20) s);
 end if;
 select * into e from events.event where id=event_id;
 if not found then return null; end if;
 if scope<>'admin' and e.stage<>'scheduled' and not(scope='student' and exists(
    select 1 from events.registration r where r.event=e.id and r.member=viewer)) then return null; end if;
 result:=events.summary(e,viewer);
 if scope='admin' then
   result:=result||jsonb_build_object('revision',e.revision,'poster',e.poster,
    'attendees',(select coalesce(jsonb_agg(x),'[]') from (
      select r.member,p.username,p.display_name,r.status,r.attendance,r.queued_at
      from events.registration r join public.profiles p on p.id=r.member where r.event=e.id
      order by r.queue_id limit 21 offset page*20) x),
    'audit',(select coalesce(jsonb_agg(x),'[]') from (
      select a.action,a.created,p.username as actor from events.audit a join public.profiles p on p.id=a.actor
      where a.event=e.id order by a.id desc limit 20) x));
 end if;
 return result;
end $$;

create function public.event_export(event_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.actor();
begin
 if viewer is null or not internal.is_admin() then raise insufficient_privilege; end if;
 if not exists(select 1 from events.event where id=event_id) then raise insufficient_privilege; end if;
 perform events.audit_event(event_id,viewer,'export');
 return (select coalesce(jsonb_agg(x),'[]') from (
   select p.username,p.display_name,r.status,r.attendance,r.queued_at
   from events.registration r join public.profiles p on p.id=r.member where r.event=event_id order by r.queue_id) x);
end $$;
revoke all on all functions in schema events from public,anon,authenticated,tpc_photo_worker;
revoke all on function public.event_apply(uuid,text,jsonb),public.event_view(text,uuid,integer),public.event_export(uuid) from public,anon,authenticated;
grant execute on function public.event_view(text,uuid,integer) to anon,authenticated;
grant execute on function public.event_apply(uuid,text,jsonb),public.event_export(uuid) to authenticated;
