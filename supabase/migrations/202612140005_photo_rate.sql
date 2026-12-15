-- Retain the reservation rate limit even if drafts are immediately discarded.
create table internal.photo_rate (
  member uuid primary key references public.members(id),
  window_start timestamptz not null,
  attempts integer not null check(attempts between 1 and 10)
);
revoke all on internal.photo_rate from public,anon,authenticated;

create function internal.photo_rate_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into internal.photo_rate as r(member,window_start,attempts)
  values(new.owner,statement_timestamp(),1)
  on conflict(member) do update set
    attempts=case when r.window_start<=statement_timestamp()-interval '1 minute' then 1 else r.attempts+1 end,
    window_start=case when r.window_start<=statement_timestamp()-interval '1 minute' then statement_timestamp() else r.window_start end
  where r.attempts<10 or r.window_start<=statement_timestamp()-interval '1 minute';
  if not found then raise exception 'Upload rate limit' using errcode='54000'; end if;
  return new;
end $$;
revoke all on function internal.photo_rate_guard() from public,anon,authenticated;
create trigger photo_rate_guard before insert on public.photo_posts
for each row execute function internal.photo_rate_guard();
