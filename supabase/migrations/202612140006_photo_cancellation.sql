-- A cancellation can arrive before the reservation reaches the server.
create table internal.photo_cancelled (
 owner uuid not null references public.members(id),
 post uuid not null,
 cancelled_at timestamptz not null default now(),
 primary key(owner,post)
);
create index photo_cancelled_age on internal.photo_cancelled(cancelled_at);
revoke all on internal.photo_cancelled from public,anon,authenticated;

create function internal.photo_check_cancelled() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from internal.photo_cancelled c where c.owner=new.owner and c.post=new.id) then
  raise exception 'Upload was cancelled' using errcode='23505';
 end if;
 return new;
end $$;
revoke all on function internal.photo_check_cancelled() from public,anon,authenticated;
create trigger photo_check_cancelled before insert on public.photo_posts
for each row execute function internal.photo_check_cancelled();

create or replace function public.photo_delete(post uuid) returns void language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); removed boolean;
begin
 if post is null then raise invalid_parameter_value; end if;
 update public.members set joined_at=joined_at where id=viewer;
 if viewer is distinct from internal.photo_actor() then raise insufficient_privilege; end if;
 delete from public.photo_posts where id=post and owner=viewer;
 removed:=found;
 if exists(select 1 from internal.photo_cancelled c where c.owner=viewer and c.post=photo_delete.post) then return; end if;
 -- Throttle unknown IDs. A real post deletion remains available at the limit.
 if not removed and (select count(*) from internal.photo_cancelled where owner=viewer)>=500 then
  raise exception 'Cancellation rate limit' using errcode='54000';
 end if;
 insert into internal.photo_cancelled values(viewer,post);
end $$;

create or replace function internal.photo_reap() returns integer
language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
 delete from public.photo_posts where published_at is null and created_at<now()-interval '24 hours';
 get diagnostics removed=row_count;
 delete from internal.photo_cancelled where cancelled_at<now()-interval '24 hours';
 return removed;
end $$;
