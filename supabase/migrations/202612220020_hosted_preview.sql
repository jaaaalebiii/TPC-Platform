-- Managed Supabase has the storage schema; the isolated local stack does not.
-- A managed project starts closed until exactly the approved addresses are inserted.
create table internal.beta_gate(singleton boolean primary key default true check(singleton), enabled boolean not null);
insert into internal.beta_gate values(true, to_regnamespace('storage') is not null);
create table internal.beta_emails(email text primary key check(
 email=lower(email) and email ~ '^[a-z0-9_+%-]+(\.[a-z0-9_+%-]+)*@sitpune\.edu\.in$'
));
alter table internal.beta_gate enable row level security;
alter table internal.beta_emails enable row level security;
revoke all on internal.beta_gate,internal.beta_emails from public,anon,authenticated,tpc_photo_worker;

create function internal.beta_email_allowed(email_value text) returns boolean
language sql stable security definer set search_path='' as $$
 select not (select enabled from internal.beta_gate where singleton)
 or exists(select 1 from internal.beta_emails where email=lower(email_value))
$$;
revoke all on function internal.beta_email_allowed(text) from public,anon,authenticated,tpc_photo_worker;

create or replace function internal.provider_eligible(member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists (
   select 1 from auth.users u where u.id=member
   and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=statement_timestamp())
   and lower(u.email) ~ '^[a-z0-9_+%-]+(\.[a-z0-9_+%-]+)*@sitpune\.edu\.in$'
   and length(split_part(u.email,'@',1))<=64
   and internal.beta_email_allowed(u.email)
 )
$$;

create or replace function internal.check_identity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.email is null or lower(new.email) !~ '^[a-z0-9_+%-]+(\.[a-z0-9_+%-]+)*@sitpune\.edu\.in$'
    or length(split_part(new.email,'@',1))>64 or coalesce(new.email_change,'')<>''
    or (tg_op='UPDATE' and new.email is distinct from old.email)
    or not internal.beta_email_allowed(new.email) then
   raise exception 'Invalid institutional or beta identity' using errcode='23514';
 end if;
 if new.email_confirmed_at is not null then
   insert into public.members(id) values(new.id) on conflict do nothing;
 end if;
 return new;
end $$;

do $$ begin
 if to_regclass('storage.buckets') is not null then
   insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
   values('tpc-private-media','tpc-private-media',false,20971520,array['image/webp','application/octet-stream'])
   on conflict(id) do nothing;
   if exists(select 1 from storage.buckets where id='tpc-private-media' and public) then
     raise exception 'TPC media bucket must be private';
   end if;
 end if;
end $$;
