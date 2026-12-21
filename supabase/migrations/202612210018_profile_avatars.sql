-- Avatar objects share the private file adapter but have their own permission
-- projection. No original bytes are retained after processing.
create table internal.profile_avatars (
 owner uuid primary key references public.profiles(id) on delete cascade,
 object_key uuid unique,
 pending_key uuid unique,
 pending_until timestamptz,
 moderated boolean not null default false,
 check((pending_key is null)=(pending_until is null))
);
alter table internal.profile_avatars enable row level security;
revoke all on internal.profile_avatars from public,anon,authenticated,tpc_photo_worker;

create function public.avatar_claim(source_bytes integer, source_hash text) returns uuid
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); claimed uuid:=gen_random_uuid();
begin
 if source_bytes is null or source_bytes not between 1 and 5242880
   or source_hash is null or source_hash !~ '^[0-9a-f]{64}$' then raise invalid_parameter_value; end if;
 update public.members set joined_at=joined_at where id=viewer;
 if viewer is distinct from internal.photo_actor() then raise insufficient_privilege; end if;
 perform internal.photo_attempt(viewer,'avatar',6);
 insert into internal.profile_avatars(owner,pending_key,pending_until)
 values(viewer,claimed,clock_timestamp()+interval '2 minutes')
 on conflict(owner) do update set pending_key=excluded.pending_key,pending_until=excluded.pending_until;
 return claimed;
end $$;

create function internal.avatar_finish(member uuid,key_value uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update internal.profile_avatars a set object_key=key_value,pending_key=null,pending_until=null
 where a.owner=member and a.pending_key=key_value and a.pending_until>clock_timestamp()
 and internal.active_member(member);
 return found;
end $$;

create function internal.avatar_release(member uuid,key_value uuid) returns void
language sql security definer set search_path='' as $$
 update internal.profile_avatars set pending_key=null,pending_until=null
 where owner=member and pending_key=key_value
$$;

create function public.avatar_remove() returns void
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor();
begin
 update public.members set joined_at=joined_at where id=viewer;
 if viewer is distinct from internal.photo_actor() then raise insufficient_privilege; end if;
 update internal.profile_avatars set object_key=null,pending_key=null,pending_until=null where owner=viewer;
end $$;

create function public.avatar_media(username text) returns uuid
language sql stable security definer set search_path='' as $$
 select a.object_key from public.profiles p join internal.profile_avatars a on a.owner=p.id
 where p.username=avatar_media.username and not a.moderated and internal.active_member(p.id)
 and (p.visibility='public' or p.id=internal.actor()
   or (p.visibility='campus' and internal.actor() is not null))
$$;

create function public.avatar_moderate(member uuid,hidden boolean,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.actor();
begin
 if not internal.is_admin() then raise insufficient_privilege; end if;
 if member is null or hidden is null or reason is null or length(btrim(reason)) not between 1 and 500
 then raise invalid_parameter_value; end if;
 update internal.profile_avatars set moderated=hidden where owner=member and object_key is not null;
 if not found then raise insufficient_privilege; end if;
 insert into editorial.audit(actor,action,target,reason)
 values(viewer,case when hidden then 'avatar_hide' else 'avatar_restore' end,member,btrim(reason));
end $$;

create or replace function internal.photo_unused(keys uuid[]) returns setof uuid
language sql stable security definer set search_path='' as $$
 select k from unnest(keys) k where not exists(
   select 1 from public.photo_images where lease=k and (ready or lease_until>now()))
 and not exists(select 1 from competition.files where lease=k and (ready or lease_until>now()))
 and not exists(select 1 from internal.profile_avatars a
   where a.object_key=k or (a.pending_key=k and a.pending_until>now()))
$$;

-- Approved comment identity fields follow the existing profile visibility rule.
create or replace function public.photo_thread(post uuid) returns setof jsonb
language sql stable security definer set search_path='' as $$
 with viewer as (select internal.actor() as id)
 select jsonb_build_object('id',c.id,'body',c.body,'created',c.created_at,'author',
   case when a.visibility='public' or a.id=v.id or (a.visibility='campus' and v.id is not null) then a.display_name end,
   'username',case when a.visibility='public' or a.id=v.id or (a.visibility='campus' and v.id is not null) then a.username end)
 from public.photo_comments c join public.photo_posts p on p.id=c.post_id
 join public.profiles a on a.id=c.member cross join viewer v
 where c.post_id=post and not c.moderated and internal.photo_visible(p,v.id) and internal.active_member(c.member)
 order by c.created_at desc,c.id desc limit 30
$$;

drop function public.directory(integer);
create function public.directory(page_number integer default 1)
returns table(id uuid,email text,title public.office,status public.account_state,avatar_hidden boolean,avatar_present boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not internal.is_admin() then raise insufficient_privilege; end if;
 if page_number is null or page_number not between 1 and 10000 then raise invalid_parameter_value; end if;
 return query select m.id,u.email::text,m.title,m.status,coalesce(a.moderated,false),a.object_key is not null
 from public.members m join auth.users u on u.id=m.id
 left join internal.profile_avatars a on a.owner=m.id
 order by m.joined_at desc,m.id limit 21 offset (page_number-1)*20;
end $$;

revoke all on function public.avatar_claim(integer,text),public.avatar_remove(),
 public.avatar_media(text),public.avatar_moderate(uuid,boolean,text),public.directory(integer)
 from public,anon,authenticated,tpc_photo_worker;
grant execute on function public.avatar_claim(integer,text),public.avatar_remove(),
 public.avatar_moderate(uuid,boolean,text),public.directory(integer) to authenticated;
grant execute on function public.avatar_media(text) to anon,authenticated;
revoke all on function internal.avatar_finish(uuid,uuid),internal.avatar_release(uuid,uuid)
 from public,anon,authenticated,tpc_photo_worker;
grant execute on function internal.avatar_finish(uuid,uuid),internal.avatar_release(uuid,uuid) to tpc_photo_worker;
