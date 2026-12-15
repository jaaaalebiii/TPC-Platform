create type public.photo_category as enum ('landscape','street','portrait','wildlife','architecture','other');
create table public.photo_posts (
 id uuid primary key,
 owner uuid not null references public.members(id),
 caption text not null check(length(caption) between 1 and 1200),
 category public.photo_category not null,
 visibility public.profile_scope not null default 'campus',
 created_at timestamptz not null default now(),
 published_at timestamptz
);
create index photo_posts_feed on public.photo_posts(published_at desc,id desc) where published_at is not null;
create index photo_posts_owner on public.photo_posts(owner,published_at desc,id desc);
create table public.photo_images (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.photo_posts(id) on delete cascade,
 position smallint not null check(position between 1 and 5),
 source_bytes integer not null check(source_bytes between 1 and 20971520),
 lease uuid unique,
 lease_until timestamptz,
 ready boolean not null default false,
 width integer,
 height integer,
 metadata jsonb not null default '{}',
 unique(post_id,position)
);
create table public.photo_likes (
 post_id uuid references public.photo_posts(id) on delete cascade,
 member uuid references public.members(id),
 primary key(post_id,member)
);
create table public.photo_bookmarks (
 post_id uuid references public.photo_posts(id) on delete cascade,
 member uuid references public.members(id),
 primary key(post_id,member)
);
create index photo_bookmark_member on public.photo_bookmarks(member,post_id);
create table public.photo_comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.photo_posts(id) on delete cascade,
 member uuid not null references public.members(id),
 body text not null check(length(body) between 1 and 600),
 created_at timestamptz not null default now()
);
create index photo_comments_post on public.photo_comments(post_id,created_at desc,id desc);

-- Browser roles have no table grants. Narrow RPCs are the data boundary.
alter table public.photo_posts enable row level security;
alter table public.photo_images enable row level security;
alter table public.photo_likes enable row level security;
alter table public.photo_comments enable row level security;
alter table public.photo_bookmarks enable row level security;
revoke all on public.photo_posts,public.photo_images,public.photo_likes,public.photo_comments,public.photo_bookmarks from public,anon,authenticated;
create table internal.photo_limits (
 singleton boolean primary key check(singleton),
 quota_bytes bigint not null check(quota_bytes>=5242880)
);
insert into internal.photo_limits values(true,536870912);
revoke all on internal.photo_limits from public,anon,authenticated;

create function internal.photo_visible(p public.photo_posts,viewer uuid,public_only boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select p.published_at is not null and internal.active_member(p.owner)
 and case when public_only then p.visibility='public'
          else p.visibility='public' or p.owner=viewer or (viewer is not null and p.visibility='campus') end
$$;
create function internal.photo_actor() returns uuid language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := internal.actor();
begin
 if viewer is null or not exists(select 1 from public.profiles where id=viewer) then raise insufficient_privilege; end if;
 return viewer;
end $$;

-- Account row writes serialize concurrent reservations (including stronger isolation levels).
create function public.photo_reserve(post uuid, caption text, category public.photo_category,
 visibility public.profile_scope, sizes integer[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid := internal.photo_actor(); existing public.photo_posts; used bigint;
begin
 update public.members set joined_at=joined_at where id=viewer;
 if viewer is distinct from internal.photo_actor() then raise insufficient_privilege; end if;
 if post is null or caption is null or length(btrim(caption)) not between 1 and 1200 or category is null or visibility is null
    or coalesce(cardinality(sizes),0) not between 1 and 5 or array_ndims(sizes)<>1
    or exists(select 1 from unnest(sizes) x where x is null or x not between 1 and 20971520) then
   raise invalid_parameter_value;
 end if;
 select * into existing from public.photo_posts where id=post;
 if found then
   if existing.owner<>viewer then raise insufficient_privilege; end if;
   if existing.caption<>btrim(caption) or existing.category<>category or existing.visibility<>visibility
      or sizes is distinct from (select array_agg(i.source_bytes order by i.position) from public.photo_images i where i.post_id=post) then
     raise exception 'Upload request changed' using errcode='23505';
   end if;
 else
   if (select count(*) from public.photo_posts p where p.owner=viewer and p.created_at>now()-interval '1 minute')>=10 then
     raise exception 'Upload rate limit' using errcode='54000';
   end if;
   select coalesce(sum(i.source_bytes+5242880),0) into used from public.photo_images i
     join public.photo_posts p on p.id=i.post_id where p.owner=viewer;
   if used+(select sum(x+5242880) from unnest(sizes) x)>(select quota_bytes from internal.photo_limits) then
     raise exception 'Photography quota exceeded' using errcode='54000';
   end if;
   insert into public.photo_posts(id,owner,caption,category,visibility) values(post,viewer,btrim(caption),category,visibility);
   insert into public.photo_images(post_id,position,source_bytes)
     select post,n,x from unnest(sizes) with ordinality as a(x,n);
 end if;
 return (select jsonb_agg(jsonb_build_object('id',i.id,'ready',i.ready) order by i.position)
   from public.photo_images i where i.post_id=post);
end $$;

create function public.photo_claim(post uuid, image uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); entry public.photo_images; published timestamptz;
begin
 select p.published_at into published from public.photo_posts p where p.id=post and p.owner=viewer for update;
 if not found then raise insufficient_privilege; end if;
 select * into entry from public.photo_images where id=image and post_id=post for update;
 if not found then raise insufficient_privilege; end if;
 if entry.ready then return '{"ready":true}'; end if;
 if published is not null then raise insufficient_privilege; end if;
 if entry.lease_until>statement_timestamp() then raise exception 'Image already processing' using errcode='23505'; end if;
 update public.photo_images set lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes' where id=image
 returning * into entry;
 return jsonb_build_object('key',entry.lease,'bytes',entry.source_bytes);
end $$;

-- A dedicated local processor role has EXECUTE only. Students cannot publish
-- arbitrary metadata or mark an upload processed.
create role tpc_photo_worker login;
create function internal.photo_finish(image uuid, attempt uuid, w integer, h integer, details jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if w not between 1 and 2400 or h not between 1 and 2400 or details is null or pg_column_size(details)>2048 then
   raise invalid_parameter_value;
 end if;
 update public.photo_images i set ready=true,width=w,height=h,metadata=details,lease_until=null
 where i.id=image and i.lease=attempt and not i.ready and i.lease_until>clock_timestamp()
   and exists(select 1 from public.photo_posts p where p.id=i.post_id and p.published_at is null and internal.active_member(p.owner));
 return found;
end $$;
create function internal.photo_release(image uuid, attempt uuid) returns void
language sql security definer set search_path='' as $$
 update public.photo_images set lease=null,lease_until=null where id=image and lease=attempt and not ready
$$;
create function internal.photo_reap() returns integer
language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
 delete from public.photo_posts where published_at is null and created_at<now()-interval '24 hours';
 get diagnostics removed=row_count;
 return removed;
end $$;
create function internal.photo_unused(keys uuid[]) returns setof uuid
language sql stable security definer set search_path='' as $$
 select k from unnest(keys) k where not exists(
   select 1 from public.photo_images where lease=k and (ready or lease_until>now()))
$$;

create function public.photo_publish(post uuid) returns void language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor();
begin
 perform 1 from public.photo_posts where id=post and owner=viewer for update;
 if not found then raise insufficient_privilege; end if;
 if not exists(select 1 from public.photo_images where post_id=post)
    or exists(select 1 from public.photo_images where post_id=post and not ready) then
   raise exception 'Images are still pending' using errcode='23505';
 end if;
 update public.photo_posts set published_at=clock_timestamp() where id=post and published_at is null;
end $$;

create function public.photo_edit(post uuid, caption text, category public.photo_category, visibility public.profile_scope)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.photo_posts p set caption=btrim(photo_edit.caption),category=photo_edit.category,visibility=photo_edit.visibility
 where p.id=post and p.owner=internal.photo_actor() and p.published_at is not null;
 if not found then raise insufficient_privilege; end if;
end $$;
create function public.photo_delete(post uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 delete from public.photo_posts where id=post and owner=internal.photo_actor();
 -- Idempotent for cancellation and for a lost response after deletion.
end $$;

create function public.photo_media(image uuid) returns uuid language sql stable security definer set search_path='' as $$
 select i.lease from public.photo_images i join public.photo_posts p on p.id=i.post_id
 where i.id=image and i.ready and internal.photo_visible(p,internal.actor())
$$;

create function public.photo_feed(category_filter public.photo_category default null, photographer text default null,
 before_time timestamptz default null,before_id uuid default null, public_only boolean default false,
 saved_only boolean default false, post_filter uuid default null) returns setof jsonb
language sql stable security definer set search_path='' as $$
 with viewer as (select internal.actor() as id)
 select jsonb_build_object(
  'id',p.id,'caption',p.caption,'category',p.category,'visibility',p.visibility,'published',p.published_at,
  'owner',coalesce(p.owner=v.id,false),
  'author',case when a.visibility='public' or a.id=v.id or (a.visibility='campus' and v.id is not null) then a.display_name end,
  'username',case when a.visibility='public' or a.id=v.id or (a.visibility='campus' and v.id is not null) then a.username end,
  'likes',(select count(*) from public.photo_likes l where l.post_id=p.id),
  'liked',exists(select 1 from public.photo_likes l where l.post_id=p.id and l.member=v.id),
  'saved',exists(select 1 from public.photo_bookmarks b where b.post_id=p.id and b.member=v.id),
  'images',(select jsonb_agg(jsonb_build_object('id',i.id,'width',i.width,'height',i.height,'metadata',i.metadata) order by i.position)
            from public.photo_images i where i.post_id=p.id and i.ready)
 )
 from viewer v cross join public.photo_posts p join public.profiles a on a.id=p.owner
 where internal.photo_visible(p,v.id,public_only)
 and (category_filter is null or p.category=category_filter)
 and (photographer is null or (a.username=photographer and
   (a.visibility='public' or a.id=v.id or (a.visibility='campus' and v.id is not null))))
 and (before_time is null or (p.published_at,p.id)<(before_time,before_id))
 and (post_filter is null or p.id=post_filter)
 and (not saved_only or exists(select 1 from public.photo_bookmarks b where b.post_id=p.id and b.member=v.id))
 order by p.published_at desc,p.id desc limit 13
$$;

create function public.photo_engage(post uuid, operation text, enabled boolean default true, message text default null)
returns void language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor();
begin
 perform 1 from public.photo_posts p where p.id=post and internal.photo_visible(p,viewer) for share;
 if not found then raise insufficient_privilege; end if;
 if operation='like' then
  if enabled then insert into public.photo_likes values(post,viewer) on conflict do nothing;
  else delete from public.photo_likes where post_id=post and member=viewer; end if;
 elsif operation='bookmark' then
  if enabled then insert into public.photo_bookmarks values(post,viewer) on conflict do nothing;
  else delete from public.photo_bookmarks where post_id=post and member=viewer; end if;
 elsif operation='comment' then
  if (select count(*) from public.photo_comments where post_id=post and member=viewer and created_at>now()-interval '1 minute')>=5 then
    raise exception 'Comment rate limit' using errcode='54000';
  end if;
  insert into public.photo_comments(post_id,member,body) values(post,viewer,btrim(message));
 else raise invalid_parameter_value;
 end if;
end $$;
create function public.photo_thread(post uuid) returns setof jsonb language sql stable security definer set search_path='' as $$
 with viewer as (select internal.actor() as id)
 select jsonb_build_object('body',c.body,'created',c.created_at,'author',
   case when a.visibility='public' or a.id=v.id or (a.visibility='campus' and v.id is not null) then a.display_name end)
 from public.photo_comments c join public.photo_posts p on p.id=c.post_id
 join public.profiles a on a.id=c.member cross join viewer v
 where c.post_id=post and internal.photo_visible(p,v.id) and internal.active_member(c.member)
 order by c.created_at desc,c.id desc limit 30
$$;

-- Remove implicit PUBLIC execution for every photography function.
do $$
declare f record;
begin
 for f in select p.oid::regprocedure as name,n.nspname as schema,p.proname from pg_proc p
   join pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('internal','public') and left(p.proname,6)='photo_'
 loop
   execute format('revoke all on function %s from public,anon,authenticated',f.name);
   if f.schema='public' then execute format('grant execute on function %s to authenticated',f.name); end if;
   if f.schema='public' and f.proname in ('photo_feed','photo_media','photo_thread') then
     execute format('grant execute on function %s to anon',f.name);
   end if;
 end loop;
end $$;
grant usage on schema internal to tpc_photo_worker;
grant execute on function internal.photo_finish(uuid,uuid,integer,integer,jsonb),internal.photo_release(uuid,uuid),
 internal.photo_reap(),internal.photo_unused(uuid[]) to tpc_photo_worker;
