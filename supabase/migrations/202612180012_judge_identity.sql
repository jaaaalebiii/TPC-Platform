alter table competition.entries add column judge_identity text check(length(judge_identity) between 1 and 100);

create function competition.guard_judging_mode() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.blind is distinct from old.blind and exists(select 1 from competition.entries where contest=old.id) then
   raise check_violation using message='Judging mode is locked after the first submission';
 end if;
 return new;
end $$;
create trigger lock_judging_mode before update of blind on competition.contests
for each row execute function competition.guard_judging_mode();

create or replace function public.contest_apply(event_id uuid, action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); c competition.contests; e competition.entries;
  requested uuid; entry_id uuid; prior competition.operations; actor_is_admin boolean:=internal.is_admin();
  kind_value text; next_stage text; tie_order uuid[]; tie_total numeric; draft_bytes bigint; marks_changed boolean;
  previous_card competition.cards; next_marks jsonb; next_note text; next_shortlist boolean; saved_version bigint;
begin
 if action in ('create','configure','schedule','judge','invite','start','cancel','archive','tie','approve','publish') and not actor_is_admin then
   raise insufficient_privilege;
 end if;
 if action='create' then
   requested:=(payload->>'operation')::uuid;
   select * into c from competition.contests where creator=viewer and create_key=requested;
   if found then return jsonb_build_object('id',c.id); end if;
   c:=competition.configure(c,payload);
   insert into competition.contests(creator,create_key,name,theme,rules,eligibility,opens,closes,entry_limit,capacity,blind,rubric)
   values(viewer,requested,c.name,c.theme,c.rules,c.eligibility,c.opens,c.closes,c.entry_limit,c.capacity,c.blind,c.rubric)
   on conflict(creator,create_key) do nothing returning * into c;
   if found then perform competition.audit_event(c.id,viewer,'created');
   else select * into c from competition.contests where creator=viewer and create_key=requested;
   end if;
   return jsonb_build_object('id',c.id);
 end if;

 c:=competition.lock_contest(event_id);
 if viewer is distinct from internal.photo_actor() or (actor_is_admin and not internal.is_admin()) then
   raise insufficient_privilege;
 end if;
 if action='configure' then
   if c.stage<>'draft' and not (c.stage='scheduled' and clock_timestamp()<c.opens) then raise check_violation; end if;
   if (payload->>'revision')::bigint is distinct from c.revision-1 then raise unique_violation; end if;
   c:=competition.configure(c,payload);
   if c.stage='scheduled' and c.opens<=clock_timestamp() then raise check_violation; end if;
   update competition.contests set name=c.name,theme=c.theme,rules=c.rules,eligibility=c.eligibility,
     opens=c.opens,closes=c.closes,entry_limit=c.entry_limit,capacity=c.capacity,blind=c.blind,rubric=c.rubric where id=c.id;
   perform competition.audit_event(c.id,viewer,'configured');

 elsif action in ('judge','invite') then
   if c.stage not in ('draft','scheduled') or (action='invite' and c.stage='scheduled' and clock_timestamp()>=c.opens)
     then raise check_violation; end if;
   kind_value:=action;
   select p.id into requested from public.profiles p where p.username=lower(btrim(payload->>'username'));
   if requested is null then raise invalid_parameter_value; end if;
   if payload->'enabled'='true'::jsonb then
     if not internal.active_member(requested) then raise insufficient_privilege; end if;
     if kind_value='judge' and (select count(*) from competition.roster where contest=c.id and kind='judge')>=20
       and not competition.is_judge(c.id,requested) then raise check_violation; end if;
     insert into competition.roster values(c.id,requested,kind_value) on conflict do nothing;
   elsif payload->'enabled'='false'::jsonb then
     delete from competition.roster where contest=c.id and member=requested and kind=kind_value;
   else raise invalid_parameter_value;
   end if;
   if found then perform competition.audit_event(c.id,viewer,action,jsonb_build_object('member',requested,'enabled',payload->'enabled')); end if;

 elsif action='reserve' or action='discard' then
   requested:=(payload->>'operation')::uuid;
   if requested is null then raise invalid_parameter_value; end if;
   -- Account locking serializes idempotency and the cross-contest storage limit.
   update public.members set joined_at=joined_at where id=viewer;
   if viewer is distinct from internal.photo_actor() then raise insufficient_privilege; end if;
   select * into prior from competition.operations where entrant=viewer and operation=requested;
   if found and prior.contest<>c.id then raise unique_violation; end if;
   if action='reserve' then
     if prior.operation is not null then
       if not exists(select 1 from competition.files f where f.id=prior.file_id
        and f.bytes=(payload->>'size')::int and f.hash=payload->>'hash') then raise unique_violation; end if;
       return competition.status(prior);
     end if;
     if not competition.open_now(c) or not competition.can_enter(c,viewer) then raise insufficient_privilege; end if;
     entry_id:=(payload->>'entry')::uuid;
     select coalesce(sum(f.bytes+5242880),0) into draft_bytes from competition.files f
     join competition.entries s on s.id=f.entry where s.entrant=viewer;
     if draft_bytes+(payload->>'size')::int+5242880>(select quota_bytes from internal.photo_limits) then
       raise exception 'Contest storage allowance exceeded' using errcode='54000';
     end if;
     perform internal.photo_attempt(viewer,'contest_reserve',20);
     if entry_id is null then
       if (select count(*) from competition.entries where contest=c.id and entrant=viewer and not withdrawn)>=c.entry_limit
         or (select count(*) from competition.entries where contest=c.id and not withdrawn)>=c.capacity
         or (select count(*) from competition.entries where contest=c.id and entrant=viewer)>=100 then
         raise exception 'Contest entry limit reached' using errcode='54000';
       end if;
       insert into competition.entries(contest,entrant,caption,consent,judge_identity)
       values(c.id,viewer,btrim(payload->>'caption'),coalesce((payload->>'consent')::boolean,false),
         case when not c.blind and payload->'judgeConsent'='true'::jsonb then nullif(btrim(payload->>'judgeIdentity'),'') end) returning * into e;
       if e.consent then
         perform competition.audit_event(c.id,viewer,'consent',jsonb_build_object('entry',e.id,'enabled',true));
       end if;
     else
       select * into e from competition.entries where id=entry_id and contest=c.id and entrant=viewer and not withdrawn;
       if not found then raise insufficient_privilege; end if;
       if e.pending_file is not null then raise unique_violation; end if;
     end if;
     insert into competition.files(entry,bytes,hash) values(e.id,(payload->>'size')::int,payload->>'hash') returning id into entry_id;
     update competition.entries set pending_file=entry_id where id=e.id;
     insert into competition.operations(entrant,operation,contest,entry,file_id)
       values(viewer,requested,c.id,e.id,entry_id) returning * into prior;
     return competition.status(prior);
   end if;
   if not competition.open_now(c) then raise check_violation; end if;
   if prior.operation is null then
     perform internal.photo_attempt(viewer,'contest_reserve',20);
     insert into competition.operations(entrant,operation,contest) values(viewer,requested,c.id) returning * into prior;
   elsif prior.file_id is not null then
     update competition.entries set pending_file=null,withdrawn=(ready_file is null)
       where id=prior.entry and pending_file=prior.file_id;
     if found then delete from competition.files where id=prior.file_id; end if;
   end if;
   return competition.status(prior);

 elsif action in ('entry_edit','withdraw','consent','score') then
   entry_id:=(payload->>'entry')::uuid;
   select * into e from competition.entries where id=entry_id and contest=c.id and not withdrawn;
   if not found then raise insufficient_privilege; end if;
   if action='score' then
     if c.stage<>'judging' or e.ready_file is null or e.entrant=viewer
       or not competition.is_judge(c.id,viewer) then raise insufficient_privilege; end if;
     if payload->'marks' is not null and not competition.marks_valid(payload->'marks',c.rubric) then raise invalid_parameter_value; end if;
     if jsonb_typeof(payload->'shortlisted') is distinct from 'boolean' then raise invalid_parameter_value; end if;
     select * into previous_card from competition.cards where entry=e.id and judge=viewer;
     next_marks:=coalesce(payload->'marks',previous_card.marks);
     next_note:=coalesce(payload->>'note','');
     next_shortlist:=(payload->>'shortlisted')::boolean;
     if previous_card.version is not null and previous_card.marks is not distinct from next_marks
         and previous_card.note=next_note and previous_card.shortlisted=next_shortlist
       then return jsonb_build_object('version',previous_card.version); end if;
     if (payload->>'version')::bigint is distinct from coalesce(previous_card.version,0) then raise unique_violation; end if;
     marks_changed:=next_marks is distinct from previous_card.marks;
     insert into competition.cards(contest,entry,judge,marks,note,shortlisted)
       values(c.id,e.id,viewer,next_marks,next_note,next_shortlist)
       on conflict(entry,judge) do update set marks=excluded.marks,note=excluded.note,
         shortlisted=excluded.shortlisted,version=cards.version+1 returning version into saved_version;
     if marks_changed then
       -- A fresh score may change a tie. Historical decisions remain audited.
       delete from competition.ties where contest=c.id;
     end if;
     return jsonb_build_object('version',saved_version);
   else
     if e.entrant<>viewer then raise insufficient_privilege; end if;
     if action='consent' then
       if jsonb_typeof(payload->'enabled') is distinct from 'boolean' then raise invalid_parameter_value; end if;
       update competition.entries set consent=(payload->>'enabled')::boolean where id=e.id;
       if e.consent is distinct from (payload->>'enabled')::boolean then
         perform competition.audit_event(c.id,viewer,'consent',jsonb_build_object('entry',e.id,'enabled',payload->'enabled'));
       end if;
     else
       if not competition.open_now(c) then raise check_violation; end if;
       if action='entry_edit' then
         update competition.entries set caption=btrim(payload->>'caption') where id=e.id;
       else
         update competition.entries set withdrawn=true,ready_file=null,pending_file=null where id=e.id;
         delete from competition.files where entry=e.id;
         perform competition.audit_event(c.id,viewer,'withdrawn',jsonb_build_object('entry',e.id));
       end if;
     end if;
   end if;

 elsif action='tie' then
   if c.stage<>'judging' or length(coalesce(btrim(payload->>'reason'),'')) not between 1 and 1000
     or jsonb_typeof(payload->'order') is distinct from 'array' then raise check_violation; end if;
   select array_agg(x::uuid) into tie_order from jsonb_array_elements_text(payload->'order') x;
   if exists(select 1 from competition.entries s where s.id=any(tie_order) and s.entrant=viewer) then raise insufficient_privilege; end if;
   select r.total into tie_total from competition.ranking(c.id) r where r.entry=tie_order[1];
   if tie_total is null or cardinality(tie_order) not between 2 and 500
     or cardinality(tie_order)<>(select count(distinct x) from unnest(tie_order) x)
     or exists(select 1 from competition.ranking(c.id) r where r.missing>0)
     or (select count(*) from competition.ranking(c.id) r where r.total=tie_total)<>cardinality(tie_order)
     or exists(select 1 from unnest(tie_order) x where not exists(
       select 1 from competition.ranking(c.id) r where r.entry=x and r.total=tie_total)) then raise check_violation; end if;
   insert into competition.ties(contest,entry,priority)
     select c.id,x,n from unnest(tie_order) with ordinality t(x,n)
     on conflict(contest,entry) do update set priority=excluded.priority;
   perform competition.audit_event(c.id,viewer,'tie_resolved',jsonb_build_object('order',tie_order,'reason',btrim(payload->>'reason')));

 elsif action in ('schedule','start','cancel','archive','approve','publish') then
   if action='schedule' and c.stage='draft' and c.opens>clock_timestamp() then next_stage:='scheduled';
   elsif action='start' and c.stage='scheduled' and c.closes<=clock_timestamp() then
     if not exists(select 1 from competition.entries where contest=c.id and ready_file is not null and not withdrawn)
       or exists(select 1 from competition.entries s where s.contest=c.id and not s.withdrawn and s.ready_file is not null
         and not exists(select 1 from competition.roster r where r.contest=c.id and r.kind='judge'
           and r.member<>s.entrant and internal.active_member(r.member)))
       or exists(select 1 from competition.roster r where r.contest=c.id and r.kind='judge' and not internal.active_member(r.member))
       then raise exception 'Each entry needs an eligible assigned judge' using errcode='23514'; end if;
     next_stage:='judging';
   elsif action='cancel' and c.stage in ('draft','scheduled','judging','approved') then next_stage:='cancelled';
   elsif action='archive' and c.stage in ('published','cancelled') then next_stage:='archived';
   elsif action='approve' and c.stage='judging' then
     if exists(select 1 from competition.ranking(c.id) where missing>0) then
       raise exception 'Complete every required scorecard before approval' using errcode='23514'; end if;
     if exists(select 1 from competition.ranking(c.id) r left join competition.ties t on t.contest=c.id and t.entry=r.entry
       group by r.total having count(*)>1 and count(distinct t.priority)<>count(*)) then
       raise exception 'Resolve all tied groups before approval' using errcode='23514'; end if;
     insert into competition.results(contest,entry,placement,aggregate)
       select c.id,r.entry,row_number() over(order by r.total desc,t.priority),r.total
       from competition.ranking(c.id) r left join competition.ties t on t.contest=c.id and t.entry=r.entry;
     update competition.contests set approved_by=viewer,approved_at=clock_timestamp() where id=c.id;
     next_stage:='approved';
   elsif action='publish' and c.stage='approved' then
     update competition.contests set published_at=clock_timestamp() where id=c.id;
     next_stage:='published';
   elsif (action,c.stage) in (('schedule','scheduled'),('start','judging'),('cancel','cancelled'),
     ('archive','archived'),('approve','approved'),('publish','published'))
     or (action='publish' and c.published_at is not null) then return jsonb_build_object('id',c.id,'stage',c.stage);
   else raise exception 'Contest lifecycle transition is unavailable' using errcode='23514';
   end if;
   update competition.contests set stage=next_stage where id=c.id;
   perform competition.audit_event(c.id,viewer,next_stage);
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('id',c.id,'stage',coalesce(next_stage,c.stage));
end $$;

create or replace function public.contest_view(area text, event_id uuid default null, page integer default 0) returns jsonb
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
       'id',e.id,'caption',case when not c.blind and e.judge_identity is not null then e.caption end,
       'photographer',case when not c.blind and internal.active_member(e.entrant) then e.judge_identity end,
       'marks',card.marks,'note',coalesce(card.note,''),'shortlisted',coalesce(card.shortlisted,false),
       'version',coalesce(card.version,0)
     ) order by e.id),'[]') from competition.entries e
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
