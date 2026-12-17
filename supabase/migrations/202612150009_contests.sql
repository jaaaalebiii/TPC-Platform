
-- Contest-owned records have no direct browser or worker grants.
create schema competition;
alter table internal.photo_attempts drop constraint photo_attempts_kind_check;
alter table internal.photo_attempts add constraint photo_attempts_kind_check
 check(kind in ('process','cancel','contest_reserve'));
revoke all on schema competition from public,anon,authenticated,tpc_photo_worker;
create table competition.contests (
 id uuid primary key default gen_random_uuid(),
 creator uuid not null references public.members(id),
 revision bigint not null default 0,
 name text not null check(length(name) between 1 and 100),
 theme text not null check(length(theme) between 1 and 300),
 rules text not null check(length(rules) between 1 and 6000),
 eligibility text not null check(eligibility in ('campus','invite')),
 opens timestamptz not null,
 closes timestamptz not null check(closes>opens),
 entry_limit integer not null check(entry_limit between 1 and 10),
 capacity integer not null check(capacity between 1 and 500),
 blind boolean not null default true,
 rubric jsonb not null,
 stage text not null default 'draft' check(stage in ('draft','scheduled','judging','approved','published','cancelled','archived')),
 approved_by uuid references public.members(id),
 approved_at timestamptz,
 published_at timestamptz,
 created_at timestamptz not null default clock_timestamp(),
 create_key uuid not null,
 unique(creator,create_key)
);
create table competition.roster (
 contest uuid not null references competition.contests(id),
 member uuid not null references public.members(id),
 kind text not null check(kind in ('judge','invite')),
 primary key(contest,member,kind)
);
create index contest_roster_member on competition.roster(member,kind,contest);
create table competition.entries (
 id uuid primary key default gen_random_uuid(),
 contest uuid not null references competition.contests(id),
 entrant uuid not null references public.members(id),
 caption text not null check(length(caption) between 1 and 300),
 consent boolean not null default false,
 withdrawn boolean not null default false,
 ready_file uuid,
 pending_file uuid,
 unique(id,contest)
);
create index contest_entry_owner on competition.entries(entrant,contest);
create index contest_entry_count on competition.entries(contest,entrant) where not withdrawn;
create table competition.operations (
 entrant uuid not null references public.members(id),
 operation uuid not null,
 contest uuid not null references competition.contests(id),
 entry uuid references competition.entries(id),
 file_id uuid,
 created_at timestamptz not null default clock_timestamp(),
 primary key(entrant,operation),
 unique(file_id)
);
create table competition.files (
 id uuid primary key default gen_random_uuid(),
 entry uuid not null references competition.entries(id),
 bytes integer not null check(bytes between 1 and 20971520),
 hash text not null check(hash ~ '^[0-9a-f]{64}$'),
 width integer,
 height integer,
 lease uuid unique,
 lease_until timestamptz,
 ready boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 unique(entry,id)
);
alter table competition.entries add foreign key(id,ready_file) references competition.files(entry,id);
alter table competition.entries add foreign key(id,pending_file) references competition.files(entry,id);
create table competition.cards (
 contest uuid not null,
 entry uuid not null,
 judge uuid not null references public.members(id),
 marks jsonb,
 note text not null default '' check(length(note)<=2000),
 shortlisted boolean not null default false,
 version bigint not null default 1,
 primary key(entry,judge),
 foreign key(entry,contest) references competition.entries(id,contest)
);
create table competition.ties (
 contest uuid not null,
 entry uuid not null,
 priority integer not null check(priority between 1 and 500),
 primary key(contest,entry),
 foreign key(entry,contest) references competition.entries(id,contest)
);
create table competition.results (
 contest uuid not null,
 entry uuid not null,
 placement integer not null,
 aggregate numeric(9,6) not null,
 primary key(contest,placement),
 unique(contest,entry),
 foreign key(entry,contest) references competition.entries(id,contest)
);
create table competition.audit (
 id bigint generated always as identity primary key,
 contest uuid not null references competition.contests(id),
 actor uuid not null references public.members(id),
 event text not null,
 detail jsonb not null default '{}',
 at timestamptz not null default clock_timestamp()
);
create index contest_audit_lookup on competition.audit(contest,id desc);
do $$
declare item record;
begin
 for item in select tablename from pg_tables where schemaname='competition' loop
  execute format('alter table competition.%I enable row level security',item.tablename);
 end loop;
end $$;
revoke all on all tables in schema competition from public,anon,authenticated,tpc_photo_worker;
alter default privileges in schema competition revoke execute on functions from public;

create function competition.audit_event(event_id uuid, viewer uuid, event_name text, detail jsonb default '{}')
returns void language sql set search_path='' as $$
 insert into competition.audit(contest,actor,event,detail) values(event_id,viewer,event_name,detail)
$$;

-- Every foreground state mutation writes this row first. Waiting requests see
-- the latest state and take the deadline decision after holding the write lock.
create function competition.lock_contest(event_id uuid) returns competition.contests
language plpgsql set search_path='' as $$
declare current competition.contests;
begin
 update competition.contests c set revision=c.revision+1 where c.id=event_id returning * into current;
 if not found then raise insufficient_privilege; end if;
 return current;
end $$;

create function competition.open_now(c competition.contests) returns boolean language sql volatile set search_path='' as $$
 select c.stage='scheduled' and clock_timestamp()>=c.opens and clock_timestamp()<c.closes
$$;
create function competition.can_enter(c competition.contests, viewer uuid) returns boolean
language sql stable set search_path='' as $$
 select viewer is not null and (c.eligibility='campus' or exists(
   select 1 from competition.roster where contest=c.id and member=viewer and kind='invite'))
$$;
create function competition.is_judge(event_id uuid, viewer uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from competition.roster where contest=event_id and member=viewer and kind='judge')
$$;

create function competition.rubric_valid(r jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare item jsonb;
begin
 if jsonb_typeof(r) is distinct from 'array' then return false; end if;
 if jsonb_array_length(r) not between 1 and 8 then return false; end if;
 for item in select value from jsonb_array_elements(r) loop
  if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'label') is distinct from 'string'
    or length(btrim(item->>'label')) not between 1 and 60
    or coalesce(item->>'max','') !~ '^([1-9]|[1-9][0-9]|100)$'
    or coalesce(item->>'weight','') !~ '^([1-9]|[1-9][0-9]|100)$' then return false; end if;
 end loop;
 return (select count(distinct lower(btrim(x->>'label')))=count(*) from jsonb_array_elements(r) x);
end $$;

create function competition.configure(c competition.contests, payload jsonb) returns competition.contests
language plpgsql set search_path='' as $$
begin
 if not competition.rubric_valid(payload->'rubric')
    or jsonb_typeof(payload->'blind') is distinct from 'boolean' then raise invalid_parameter_value; end if;
 c.name:=btrim(payload->>'name'); c.theme:=btrim(payload->>'theme'); c.rules:=btrim(payload->>'rules');
 c.eligibility:=payload->>'eligibility'; c.opens:=(payload->>'opens')::timestamptz;
 c.closes:=(payload->>'closes')::timestamptz; c.entry_limit:=(payload->>'limit')::integer;
 c.capacity:=(payload->>'capacity')::integer; c.blind:=(payload->>'blind')::boolean; c.rubric:=payload->'rubric';
 if not isfinite(c.opens) or not isfinite(c.closes) then raise invalid_parameter_value; end if;
 return c;
end $$;

create function competition.status(o competition.operations) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('operation',o.operation,'entry',o.entry,'file',o.file_id,
  'state',case when e.withdrawn or f.id is null then 'closed' when e.ready_file=f.id then 'ready' else 'pending' end,
  'hash',f.hash,'size',f.bytes)
 from (values(1)) t(n) left join competition.entries e on e.id=o.entry
 left join competition.files f on f.id=o.file_id and f.id in (e.ready_file,e.pending_file)
$$;
