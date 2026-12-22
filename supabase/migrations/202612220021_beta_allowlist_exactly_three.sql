-- Fail closed if the database allowlist is not exactly the three configured
-- preview identities. M7C deployment docs require the same list in both places.
create or replace function internal.beta_email_allowed(email_value text) returns boolean
language sql stable security definer set search_path='' as $$
 select not (select enabled from internal.beta_gate where singleton)
 or ((select count(*)=3 from internal.beta_emails)
     and exists(select 1 from internal.beta_emails where email=lower(email_value)))
$$;
revoke all on function internal.beta_email_allowed(text) from public,anon,authenticated,tpc_photo_worker;
-- The hosted worker connects directly to run only its explicitly granted
-- security-definer procedures; it receives no table privileges or memberships.
grant connect on database postgres to tpc_photo_worker;
