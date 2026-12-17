
create function public.contest_view(area text, event_id uuid default null, page integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid:=internal.actor(); c competition.contests; summary jsonb; has_assignment boolean;
begin
 if area is null or area not in ('public','student','admin') or page is null or page not between 0 and 10000 then
   raise invalid_parameter_value;
 end if;
 if (area='student' and viewer is null) or (area='admin' and not internal.is_admin()) then raise insufficient_privilege; end if;
 if event_id is null then
   return (select coalesce(jsonb_agg(s),'[]') from (
     select c0.id,c0.name,c0.theme,c0.opens,c0.closes,c0.stage,
       (area='student' and competition.is_judge(c0.id,viewer)) as assigned,
       (select count(*) from competition.entries e where area='student' and e.contest=c0.id and e.entrant=viewer) as attempts
     from competition.contests c0 where
       area='admin' or (c0.stage not in ('draft','cancelled') and
         (c0.stage<>'archived' or c0.published_at is not null))
       or (area='student' and exists(select 1 from competition.entries e where e.contest=c0.id and e.entrant=viewer))
     order by c0.opens desc,c0.id desc limit 21 offset page*20
   ) s);
 end if;
 select * into c from competition.contests where id=event_id;
 if not found then return null; end if;
 if area<>'admin' and (c.stage in ('draft','cancelled') or (c.stage='archived' and c.published_at is null))
   and not (area='student' and exists(select 1 from competition.entries where contest=c.id and entrant=viewer)) then return null; end if;
 summary:=jsonb_build_object('id',c.id,'name',c.name,'theme',c.theme,'rules',c.rules,'opens',c.opens,'closes',c.closes,
   'stage',c.stage,'limit',c.entry_limit,'capacity',c.capacity,'eligibility',c.eligibility,'blind',c.blind,'rubric',c.rubric,
   'published',c.published_at,'canEnter',area='student' and competition.can_enter(c,viewer) and competition.open_now(c));
 if c.published_at is not null then
   summary:=summary||jsonb_build_object('results',(select coalesce(jsonb_agg(jsonb_build_object(
     'rank',r.placement,'total',r.aggregate,'mine',area='student' and e.entrant=viewer,
     'image',case when e.consent and internal.active_member(e.entrant) then e.id end,
     'caption',case when e.consent and internal.active_member(e.entrant) then e.caption end,
     'photographer',case when e.consent and p.visibility='public' and internal.active_member(e.entrant) then p.display_name end
   ) order by r.placement),'[]')
   from competition.results r join competition.entries e on e.id=r.entry join public.profiles p on p.id=e.entrant where r.contest=c.id));
 end if;
 if area='student' then
   has_assignment:=competition.is_judge(c.id,viewer);
   summary:=summary||jsonb_build_object('assigned',has_assignment,'entries',(select coalesce(jsonb_agg(jsonb_build_object(
     'id',e.id,'caption',e.caption,'consent',e.consent,'ready',e.ready_file is not null,'withdrawn',e.withdrawn,
     'pending',case when o.operation is not null then competition.status(o) end
   ) order by e.withdrawn,e.id),'[]') from (
     select * from competition.entries e0 where e0.contest=c.id and e0.entrant=viewer
       order by e0.withdrawn,e0.id limit 100
   ) e left join competition.operations o on o.file_id=e.pending_file));
   if has_assignment and c.stage='judging' then
     summary:=summary||jsonb_build_object('judging',(select coalesce(jsonb_agg(jsonb_build_object(
       'id',e.id,'caption',case when not c.blind then e.caption end,
       'photographer',case when not c.blind and internal.active_member(e.entrant) then p.display_name end,
       'marks',card.marks,'note',coalesce(card.note,''),'shortlisted',coalesce(card.shortlisted,false),
       'version',coalesce(card.version,0)
     ) order by e.id),'[]') from competition.entries e join public.profiles p on p.id=e.entrant
       left join competition.cards card on card.entry=e.id and card.judge=viewer
       where e.contest=c.id and e.entrant<>viewer and not e.withdrawn and e.ready_file is not null));
   end if;
 elsif area='admin' then
   summary:=summary||jsonb_build_object('revision',c.revision,
     'roster',(select coalesce(jsonb_agg(jsonb_build_object('username',p.username,'kind',r.kind) order by r.kind,p.username),'[]')
       from competition.roster r join public.profiles p on p.id=r.member where r.contest=c.id),
     'ranking',(select coalesce(jsonb_agg(jsonb_build_object('entry',r.entry,'total',r.total,'missing',r.missing,'priority',t.priority)
       order by r.total desc nulls last,t.priority,r.entry),'[]') from competition.ranking(c.id) r
       left join competition.ties t on t.contest=c.id and t.entry=r.entry),
     'audit',(select coalesce(jsonb_agg(a),'[]') from (select l.event,l.detail,l.at,p.username as actor from competition.audit l
       left join public.profiles p on p.id=l.actor where l.contest=c.id and l.event not in ('withdrawn','consent')
       order by l.id desc limit 50) a));
 end if;
 return summary;
end $$;

create function public.contest_operation(event_id uuid, operation uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor();
begin
 return (select competition.status(o) from competition.operations o
   where o.entrant=viewer and o.operation=contest_operation.operation and o.contest=event_id);
end $$;

create function public.contest_media(entry_id uuid, purpose text) returns uuid
language sql stable security definer set search_path='' as $$
 with viewer as (select internal.actor() id)
 select f.lease
 from competition.entries e join competition.contests c on c.id=e.contest
 join competition.files f on f.id=e.ready_file cross join viewer v
 where e.id=entry_id and not e.withdrawn and f.ready and
  case purpose
   when 'mine' then e.entrant=v.id
   when 'judge' then c.stage='judging' and e.entrant<>v.id and competition.is_judge(c.id,v.id)
   when 'tie' then c.stage='judging' and e.entrant<>v.id and internal.is_admin() and exists(
     select 1 from competition.ranking(c.id) r join competition.ranking(c.id) other
       on other.entry<>r.entry and other.total=r.total where r.entry=e.id)
   when 'gallery' then c.published_at is not null and e.consent and internal.active_member(e.entrant)
                       and exists(select 1 from competition.results r where r.contest=c.id and r.entry=e.id)
   else false
  end
$$;

create function public.contest_claim(event_id uuid, file_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); c competition.contests; f competition.files;
begin
 c:=competition.lock_contest(event_id);
 if viewer is distinct from internal.photo_actor() then raise insufficient_privilege; end if;
 select f0.* into f from competition.files f0 join competition.entries e on e.id=f0.entry
   where f0.id=file_id and e.contest=c.id and e.entrant=viewer and not e.withdrawn
     and f0.id in (e.pending_file,e.ready_file);
 if not found then raise insufficient_privilege; end if;
 if f.ready then return '{"ready":true}'; end if;
 if not competition.open_now(c) or not competition.can_enter(c,viewer) then raise check_violation; end if;
 if f.lease_until>clock_timestamp() then raise unique_violation; end if;
 perform internal.photo_attempt(viewer,'process',12);
 update competition.files set lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes'
   where id=f.id returning * into f;
 return jsonb_build_object('key',f.lease,'size',f.bytes,'hash',f.hash);
end $$;

create function internal.contest_finish(file_id uuid, attempt uuid, w integer, h integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare c competition.contests; e competition.entries; old_file uuid;
begin
 select e0.* into e from competition.entries e0 join competition.files f on f.entry=e0.id where f.id=file_id;
 if not found then return false; end if;
 c:=competition.lock_contest(e.contest);
 if not competition.open_now(c) or not internal.active_member(e.entrant) or not competition.can_enter(c,e.entrant) then return false; end if;
 select * into e from competition.entries e0 where e0.id=e.id and not e0.withdrawn and e0.pending_file=file_id;
 if not found or w not between 1 and 2400 or h not between 1 and 2400 then return false; end if;
 old_file:=e.ready_file;
 update competition.files f set ready=true,lease_until=null,width=w,height=h
   where f.id=file_id and f.lease=attempt and not f.ready and f.lease_until>clock_timestamp();
 if not found then return false; end if;
 update competition.entries set ready_file=file_id,pending_file=null where id=e.id;
 delete from competition.files where id=old_file;
 return true;
end $$;

create function internal.contest_release(file_id uuid, attempt uuid) returns void
language sql security definer set search_path='' as $$
 update competition.files set lease=null,lease_until=null where id=file_id and lease=attempt and not ready
$$;

create function internal.contest_reap() returns integer
language plpgsql security definer set search_path='' as $$
declare event_id uuid; removed integer:=0; n integer;
begin
 for event_id in select c.id from competition.contests c where exists(
   select 1 from competition.entries e join competition.files f on f.id=e.pending_file
   where e.contest=c.id and f.created_at<clock_timestamp()-interval '24 hours')
   order by c.id for update skip locked loop
   with stale as (
     select f.id,f.entry from competition.files f join competition.entries e on e.pending_file=f.id
       where e.contest=event_id and f.created_at<clock_timestamp()-interval '24 hours'
         and (f.lease_until is null or f.lease_until<clock_timestamp())
   ), released as (
     update competition.entries e set pending_file=null,withdrawn=(ready_file is null)
       from stale s where s.entry=e.id returning s.id
   )
   delete from competition.files f using released r where f.id=r.id;
   get diagnostics n=row_count;
   removed:=removed+n;
 end loop;
 return removed;
end $$;

create or replace function internal.photo_unused(keys uuid[]) returns setof uuid
language sql stable security definer set search_path='' as $$
 select k from unnest(keys) k where not exists(
   select 1 from public.photo_images where lease=k and (ready or lease_until>now()))
 and not exists(select 1 from competition.files where lease=k and (ready or lease_until>now()))
$$;

revoke all on function public.contest_view(text,uuid,integer),public.contest_media(uuid,text),
 public.contest_claim(uuid,uuid),public.contest_operation(uuid,uuid),
 internal.contest_finish(uuid,uuid,integer,integer),internal.contest_release(uuid,uuid),internal.contest_reap()
 from public,anon,authenticated,tpc_photo_worker;
grant execute on function public.contest_view(text,uuid,integer),public.contest_media(uuid,text) to anon,authenticated;
grant execute on function public.contest_claim(uuid,uuid),public.contest_operation(uuid,uuid) to authenticated;
grant execute on function internal.contest_finish(uuid,uuid,integer,integer),internal.contest_release(uuid,uuid),internal.contest_reap()
 to tpc_photo_worker;
revoke all on all functions in schema competition from public,anon,authenticated,tpc_photo_worker;
