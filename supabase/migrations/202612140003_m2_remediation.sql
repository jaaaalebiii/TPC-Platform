-- A provider account is eligible independently of whether it has a live session.
create function internal.provider_eligible(member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists (
   select 1 from auth.users u where u.id=member
   and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=statement_timestamp())
   and lower(u.email) ~ '^[a-z0-9_+%-]+(\.[a-z0-9_+%-]+)*@sitpune\.edu\.in$'
   and length(split_part(u.email,'@',1))<=64
 )
$$;
revoke all on function internal.provider_eligible(uuid) from public,anon,authenticated;

create or replace function internal.actor() returns uuid
language sql stable security definer set search_path='' as $$
 select m.id from public.members m
 join auth.sessions s on s.user_id=m.id
 where m.id=auth.uid() and m.status='active' and internal.provider_eligible(m.id)
 and s.id=(auth.jwt()->>'session_id')::uuid and s.created_at>m.sessions_after
 and s.created_at+interval '1 hour'>statement_timestamp()
 and (s.not_after is null or s.not_after>statement_timestamp())
 and (auth.jwt()->>'exp')::bigint>extract(epoch from statement_timestamp())
 and auth.jwt()->'amr' @> '[{"method":"otp"}]'::jsonb
$$;

create or replace function internal.active_member(member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select internal.provider_eligible(member) and
 exists(select 1 from public.members where id=member and status='active')
$$;

-- Write the sentinel to serialize changes. Repeatable-read transactions with
-- stale snapshots fail rather than making a decision from an outdated count.
create function internal.lock_governance() returns void
language sql security definer set search_path='' as $$
 update internal.governance set singleton=true where singleton
$$;
create function internal.lock_governance_statement() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform internal.lock_governance();
 return null;
end $$;
revoke all on function internal.lock_governance(),internal.lock_governance_statement() from public,anon,authenticated;
create trigger guard_provider_eligibility
 before update of banned_until,deleted_at,email,email_confirmed_at on auth.users
 for each statement execute function internal.lock_governance_statement();
create trigger guard_membership_eligibility
 before update of title,status on public.members
 for each statement execute function internal.lock_governance_statement();

create function internal.eligible_admin_exists(excluded uuid default null) returns boolean
language sql volatile security definer set search_path='' as $$
 select exists(select 1 from public.members m
 where m.title<>'student' and m.status='active'
 and m.id is distinct from excluded and internal.provider_eligible(m.id))
$$;
revoke all on function internal.eligible_admin_exists(uuid) from public,anon,authenticated;

alter table public.audit_log add column operator_role name, add column recovery_reference text;
alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check(action in ('bootstrap','membership','recovery'));
alter table public.audit_log add constraint recovery_metadata_required
 check(action<>'recovery' or (actor is null and operator_role is not null and recovery_reference is not null));

create or replace function internal.record_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 before_admin boolean := old.title<>'student' and old.status='active';
 after_admin boolean := new.title<>'student' and new.status='active';
 who uuid := internal.actor();
begin
 if before_admin and not after_admin and internal.provider_eligible(old.id)
    and not internal.eligible_admin_exists(old.id) then
  raise exception 'Keep at least one eligible administrator' using errcode='23514';
 end if;
 -- Retain the historical membership count for bootstrap bookkeeping only.
 if before_admin<>after_admin then
  update internal.governance set active_admins=active_admins+case when after_admin then 1 else -1 end;
 end if;
 if new.status<>old.status then new.sessions_after=clock_timestamp(); end if;
 insert into public.audit_log(actor,target,action,old_title,new_title,old_status,new_status)
 values(who,old.id,case when who is null then 'bootstrap' else 'membership' end,old.title,new.title,old.status,new.status);
 return new;
end $$;

create or replace function internal.bootstrap(member uuid,office_title public.office) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform internal.lock_governance();
 if office_title is null or office_title='student'
    or exists(select 1 from public.audit_log where new_title<>'student') then
  raise exception 'Bootstrap unavailable';
 end if;
 update public.members set title=office_title
 where id=member and status='active' and title='student' and internal.provider_eligible(id);
 if not found then raise exception 'Verified active account required'; end if;
end $$;

-- Privileged break-glass procedure. External provider bans still take effect.
create function internal.recover_admin(member uuid,office_title public.office,incident text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform internal.lock_governance();
 if internal.eligible_admin_exists() or not exists(select 1 from public.audit_log where new_title<>'student') then
  raise exception 'Recovery requires prior administration and zero eligible office bearers';
 end if;
 if office_title is null or office_title='student' or incident is null
    or incident !~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$' then
  raise exception 'Office title and incident reference required';
 end if;
 update public.members set title=office_title,sessions_after=clock_timestamp()
 where id=member and status='active' and title='student' and internal.provider_eligible(id);
 if not found then raise exception 'Verified active student required'; end if;
 -- A changed title always writes exactly one audit event in this session.
 update public.audit_log set action='recovery',actor=null,operator_role=session_user,recovery_reference=incident
 where id=currval(pg_get_serial_sequence('public.audit_log','id'));
end $$;
revoke all on function internal.recover_admin(uuid,public.office,text) from public,anon,authenticated;

create or replace function public.manage_member(target_id uuid,expected_title public.office,expected_status public.account_state,
 next_title public.office,next_status public.account_state)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not internal.is_admin() then raise insufficient_privilege; end if;
 perform internal.lock_governance();
 if not internal.is_admin() or (target_id=internal.actor() and next_title<>expected_title and next_title<>'student') then
  raise insufficient_privilege;
 end if;
 update public.members set title=next_title,status=next_status
 where id=target_id and title=expected_title and status=expected_status;
 if not found then raise exception 'Member changed. Reload before retrying.' using errcode='40001'; end if;
end $$;

-- Explicit projection for both viewer roles. An internal account ID is not
-- readable or usable as a filter through the public profiles table.
revoke select,insert on public.profiles from anon,authenticated;
grant select(username,display_name,bio,interests,instagram,website) on public.profiles to anon,authenticated;
grant insert(username,display_name,bio,interests,instagram,website,visibility) on public.profiles to authenticated;
create function public.own_profile()
returns table(username text,display_name text,bio text,interests text,instagram text,website text,visibility public.profile_scope)
language sql stable security definer set search_path='' as $$
 select p.username,p.display_name,p.bio,p.interests,p.instagram,p.website,p.visibility
 from public.profiles p where p.id=internal.actor()
$$;
revoke all on function public.own_profile() from public,anon;
grant execute on function public.own_profile() to authenticated;
