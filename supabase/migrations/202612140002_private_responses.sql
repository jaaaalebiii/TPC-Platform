-- PostgREST pre-request hook. Prevent reuse after logout, suspension or visibility changes.
create function internal.private_response() returns void
language plpgsql set search_path='' as $$
begin
 perform set_config('response.headers','[{"Cache-Control":"private, no-store"},{"Vary":"Authorization"}]',true);
end $$;
revoke all on function internal.private_response() from public;
grant execute on function internal.private_response() to anon, authenticated;
