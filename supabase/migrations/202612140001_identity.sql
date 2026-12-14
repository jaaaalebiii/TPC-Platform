-- Run as the migration owner after Supabase Auth migrations.
create schema if not exists internal;
revoke all on schema internal from public, anon, authenticated;
revoke create on schema public from public,anon,authenticated;
grant usage on schema public to anon,authenticated;
grant usage on schema auth to authenticated;
grant execute on function auth.uid(),auth.jwt() to authenticated;

create type public.office as enum ('student','president','secretary','treasurer');
create type public.account_state as enum ('active','suspended');
create type public.profile_scope as enum ('private','campus','public');

create table public.members (
 id uuid primary key references auth.users(id) on delete restrict,
 title public.office not null default 'student',
 status public.account_state not null default 'active',
 sessions_after timestamptz not null default '-infinity',
 joined_at timestamptz not null default now()
);
create index members_directory on public.members(joined_at desc,id);
create table public.profiles (
 id uuid primary key default auth.uid() references public.members(id) on delete restrict,
 username text unique not null check(username ~ '^[a-z][a-z0-9_]{2,29}$'),
 display_name text not null check(length(btrim(display_name)) between 1 and 80 and length(display_name)<=80 and display_name !~ '[[:cntrl:]]'),
 bio text not null default '' check(length(bio)<=500),
 interests text not null default '' check(length(interests)<=200),
 instagram text not null default '' check(instagram='' or (instagram ~ '^[A-Za-z0-9_][A-Za-z0-9_.]{0,29}$' and instagram !~ '(\.\.|\.$)')),
 website text not null default '' check(website='' or (length(website)<=300 and website ~ '^https://([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}(/[A-Za-z0-9_./~?&=%+#@-]*)?$')),
 visibility public.profile_scope not null default 'private'
);
create table public.audit_log (
 id bigint generated always as identity primary key,
 occurred_at timestamptz not null default clock_timestamp(),
 actor uuid references public.members(id),
 target uuid not null references public.members(id),
 action text not null check(action in ('bootstrap','membership')),
 old_title public.office not null,new_title public.office not null,
 old_status public.account_state not null,new_status public.account_state not null
);
create index audit_by_target on public.audit_log(target,occurred_at desc);
create index audit_by_actor on public.audit_log(actor,occurred_at desc);
alter table public.members enable row level security;
alter table public.profiles enable row level security;
alter table public.audit_log enable row level security;
revoke all on public.members,public.profiles,public.audit_log from public,anon,authenticated;

-- Restrict creation as well as changes via the raw Auth API. Never trust metadata.
create function internal.check_identity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.email is null or lower(new.email) !~ '^[a-z0-9_+%-]+(\.[a-z0-9_+%-]+)*@sitpune\.edu\.in$'
    or length(split_part(new.email,'@',1))>64 or coalesce(new.email_change,'')<>''
    or (tg_op='UPDATE' and new.email is distinct from old.email) then
   raise exception 'Invalid institutional identity' using errcode='23514';
 end if;
 if new.email_confirmed_at is not null then
   insert into public.members(id) values(new.id) on conflict do nothing;
 end if;
 return new;
end $$;
create trigger institutional_identity after insert or update of email,email_change,email_confirmed_at
on auth.users for each row execute function internal.check_identity();

-- Non-exposed schema. Check the actual session on every statement, including after logout.
create function internal.actor() returns uuid language sql stable security definer set search_path='' as $$
 select m.id from public.members m
 join auth.users u on u.id=m.id
 join auth.sessions s on s.user_id=m.id
 where m.id=auth.uid() and m.status='active' and u.email_confirmed_at is not null
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and s.id=(auth.jwt()->>'session_id')::uuid and s.created_at>m.sessions_after
 and (s.not_after is null or s.not_after>now())
 and (auth.jwt()->>'exp')::bigint > extract(epoch from now())
 and auth.jwt()->'amr' @> '[{"method":"otp"}]'::jsonb
$$;
create function internal.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.members where id=internal.actor() and title in ('president','secretary','treasurer'))
$$;
create function internal.active_member(member uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.members where id=member and status='active')
$$;
revoke all on all functions in schema internal from public;
grant usage on schema internal to anon,authenticated;
grant execute on function internal.actor(),internal.is_admin() to authenticated;
grant execute on function internal.active_member(uuid) to anon,authenticated;

grant select on public.members,public.audit_log to authenticated;
grant select on public.profiles to anon,authenticated;
grant insert,update(username,display_name,bio,interests,instagram,website,visibility) on public.profiles to authenticated;
create policy own_membership on public.members for select to authenticated using(id=(select internal.actor()));
create policy admin_audit on public.audit_log for select to authenticated using((select internal.is_admin()));
create policy published on public.profiles for select to anon using(visibility='public' and internal.active_member(id));
create policy visible_profiles on public.profiles for select to authenticated using(
 (select internal.actor()) is not null and (id=(select internal.actor()) or (visibility in ('public','campus') and internal.active_member(id))));
create policy own_creation on public.profiles for insert to authenticated with check(id=(select internal.actor()));
create policy own_edits on public.profiles for update to authenticated using(id=(select internal.actor())) with check(id=(select internal.actor()));

-- A singleton serializes office changes. The counter check is atomic even under contention.
create table internal.governance(singleton boolean primary key check(singleton), active_admins integer not null check(active_admins>=0));
insert into internal.governance values(true,0);
revoke all on internal.governance from public,anon,authenticated;
create function internal.record_change() returns trigger language plpgsql security definer set search_path='' as $$
declare
 before_admin boolean := old.title<>'student' and old.status='active';
 after_admin boolean := new.title<>'student' and new.status='active';
 remaining integer;
 who uuid := internal.actor();
begin
 if before_admin<>after_admin then
  update internal.governance set active_admins=active_admins+case when after_admin then 1 else -1 end
   returning active_admins into strict remaining;
  if remaining<1 then raise exception 'Keep at least one active administrator' using errcode='23514'; end if;
 end if;
 if new.status<>old.status then new.sessions_after=clock_timestamp(); end if;
 insert into public.audit_log(actor,target,action,old_title,new_title,old_status,new_status)
 values(who,old.id,case when who is null then 'bootstrap' else 'membership' end,old.title,new.title,old.status,new.status);
 return new;
end $$;
create trigger record_membership before update of title,status on public.members for each row
when(old.title is distinct from new.title or old.status is distinct from new.status)
execute function internal.record_change();

create function internal.bootstrap(member uuid,office_title public.office) returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from internal.governance where singleton for update;
 if office_title='student' or (select active_admins from internal.governance)<>0 then
  raise exception 'Bootstrap unavailable';
 end if;
 update public.members set title=office_title where id=member and status='active';
 if not found then raise exception 'Verified active account required'; end if;
end $$;
revoke all on function internal.record_change(),internal.bootstrap(uuid,public.office) from public,anon,authenticated;

create function public.manage_member(target_id uuid,expected_title public.office,expected_status public.account_state,
 next_title public.office,next_status public.account_state)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not internal.is_admin() then raise insufficient_privilege; end if;
 perform 1 from internal.governance where singleton for update;
 -- Re-check after waiting, before reading or writing the target.
 if not internal.is_admin() or (target_id=internal.actor() and next_title<>expected_title and next_title<>'student') then
  raise insufficient_privilege;
 end if;
 update public.members set title=next_title,status=next_status
 where id=target_id and title=expected_title and status=expected_status;
 if not found then raise exception 'Member changed. Reload before retrying.' using errcode='40001'; end if;
end $$;
create function public.directory(page_number integer default 1)
returns table(id uuid,email text,title public.office,status public.account_state)
language plpgsql stable security definer set search_path='' as $$
begin
 if not internal.is_admin() then raise insufficient_privilege; end if;
 if page_number is null or page_number not between 1 and 10000 then raise invalid_parameter_value; end if;
 return query select m.id,u.email::text,m.title,m.status from public.members m join auth.users u on u.id=m.id
 order by m.joined_at desc,m.id limit 21 offset (page_number-1)*20;
end $$;
revoke all on function public.manage_member(uuid,public.office,public.account_state,public.office,public.account_state),public.directory(integer) from public,anon;
grant execute on function public.manage_member(uuid,public.office,public.account_state,public.office,public.account_state),public.directory(integer) to authenticated;
