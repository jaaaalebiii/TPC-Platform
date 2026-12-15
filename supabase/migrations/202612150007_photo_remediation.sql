
-- The operation ledger retains identifiers independently of post lifetime.
create table internal.photo_operations (
  owner uuid not null references public.members(id),
  operation uuid not null,
  post_id uuid unique,
  created_at timestamptz not null default clock_timestamp(),
  primary key(owner, operation),
  unique(owner, post_id)
);
alter table internal.photo_operations enable row level security;
revoke all on internal.photo_operations from public,anon,authenticated;
insert into internal.photo_operations(owner,operation,post_id,created_at)
  select owner,id,id,created_at from public.photo_posts;
insert into internal.photo_operations(owner,operation,post_id,created_at)
  select c.owner,c.post,
    case when row_number() over(partition by c.post order by c.cancelled_at,c.owner)=1
          and not exists(select 1 from public.photo_posts p where p.id=c.post) then c.post end,
    c.cancelled_at from internal.photo_cancelled c on conflict do nothing;
alter table public.photo_posts add foreign key(owner,id)
  references internal.photo_operations(owner,post_id);
alter table public.photo_images add column source_sha256 text
  check(source_sha256 ~ '^[0-9a-f]{64}$');

create table internal.photo_attempts (
  member uuid not null references public.members(id),
  kind text not null check(kind in ('process','cancel')),
  window_start timestamptz not null,
  attempts integer not null check(attempts between 1 and 20),
  primary key(member,kind)
);
alter table internal.photo_attempts enable row level security;
revoke all on internal.photo_attempts from public,anon,authenticated;
create function internal.photo_attempt(viewer uuid, action text, capacity integer)
returns void language plpgsql set search_path='' as $$
begin
  insert into internal.photo_attempts as r values(viewer,action,clock_timestamp(),1)
  on conflict(member,kind) do update set
    attempts=case when r.window_start<=clock_timestamp()-interval '1 minute' then 1 else r.attempts+1 end,
    window_start=case when r.window_start<=clock_timestamp()-interval '1 minute' then clock_timestamp() else r.window_start end
  where r.attempts<capacity or r.window_start<=clock_timestamp()-interval '1 minute';
  if not found then raise exception 'Photography attempt limit' using errcode='54000'; end if;
end $$;
revoke all on function internal.photo_attempt(uuid,text,integer) from public,anon,authenticated;

create function internal.photo_upload_state(op internal.photo_operations) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object(
   'operation',op.operation,'id',op.post_id,
   'state',case when p.id is null then 'closed' when p.published_at is null then 'draft' else 'published' end,
   'caption',p.caption,'category',p.category,'visibility',p.visibility,
   'images',coalesce((select jsonb_agg(jsonb_build_object(
     'id',i.id,'ready',i.ready,'size',i.source_bytes,'hash',i.source_sha256) order by i.position)
     from public.photo_images i where i.post_id=p.id),'[]'::jsonb))
 from (values(1)) v(n) left join public.photo_posts p on p.id=op.post_id
$$;
revoke all on function internal.photo_upload_state(internal.photo_operations) from public,anon,authenticated;

drop function public.photo_reserve(uuid,text,public.photo_category,public.profile_scope,integer[]);
create function public.photo_reserve(operation uuid, caption text, category public.photo_category,
 visibility public.profile_scope, sizes integer[], hashes text[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); entry internal.photo_operations;
  state jsonb; permanent_id uuid; used bigint;
begin
  update public.members set joined_at=joined_at where id=viewer;
  if viewer is distinct from internal.photo_actor() then raise insufficient_privilege; end if;
  if operation is null or caption is null or length(btrim(caption)) not between 1 and 1200
     or category is null or visibility is null
     or coalesce(cardinality(sizes),0) not between 1 and 5 or array_ndims(sizes)<>1
     or cardinality(hashes) is distinct from cardinality(sizes) or array_ndims(hashes)<>1
     or exists(select 1 from unnest(sizes,hashes) a(n,h)
               where n is null or n not between 1 and 20971520 or h is null or h !~ '^[0-9a-f]{64}$') then
    raise invalid_parameter_value;
  end if;
  select * into entry from internal.photo_operations o
    where o.owner=viewer and o.operation=photo_reserve.operation;
  if found then
    state:=internal.photo_upload_state(entry);
    if state->>'state'='published' then return state; end if;
    if state->>'state'='closed' or state->>'caption'<>btrim(caption)
       or state->>'category'<>category::text or state->>'visibility'<>visibility::text
       or exists(select 1 from unnest(sizes,hashes) with ordinality a(n,h,pos)
         where jsonb_extract_path_text(state,'images',(pos-1)::text,'size') is distinct from n::text
            or jsonb_extract_path_text(state,'images',(pos-1)::text,'hash') is distinct from h)
       or jsonb_array_length(state->'images')<>cardinality(sizes) then
      raise exception 'Upload request changed or closed' using errcode='23505';
    end if;
    return state;
  end if;

  select coalesce(sum(i.source_bytes+5242880),0) into used from public.photo_images i
    join public.photo_posts p on p.id=i.post_id where p.owner=viewer;
  if used+(select sum(n+5242880) from unnest(sizes) n)>(select quota_bytes from internal.photo_limits) then
    raise exception 'Photography quota exceeded' using errcode='54000';
  end if;
  -- The permanent unique constraint also rejects collisions with deleted IDs.
  permanent_id:=gen_random_uuid();
  insert into internal.photo_operations(owner,operation,post_id)
    values(viewer,operation,permanent_id) returning * into entry;
  insert into public.photo_posts(id,owner,caption,category,visibility)
    values(permanent_id,viewer,btrim(caption),category,visibility);
  insert into public.photo_images(post_id,position,source_bytes,source_sha256)
    select permanent_id,pos,n,h from unnest(sizes,hashes) with ordinality a(n,h,pos);
  return internal.photo_upload_state(entry);
end $$;

create function public.photo_uploads(operation uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor();
begin
  return coalesce((select jsonb_agg(internal.photo_upload_state(o) order by o.created_at desc)
    from internal.photo_operations o where o.owner=viewer and
      (case when operation is not null then o.operation=photo_uploads.operation
       else exists(select 1 from public.photo_posts p where p.id=o.post_id and p.published_at is null) end)
  ),'[]'::jsonb);
end $$;

create function public.photo_discard(operation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); entry internal.photo_operations;
begin
  if operation is null then raise invalid_parameter_value; end if;
  update public.members set joined_at=joined_at where id=viewer;
  if viewer is distinct from internal.photo_actor() then raise insufficient_privilege; end if;
  select * into entry from internal.photo_operations o where o.owner=viewer and o.operation=photo_discard.operation;
  if found then
    -- Recheck publication under the row lock. Discard can never delete a published post.
    delete from public.photo_posts p where p.id=entry.post_id and p.published_at is null;
  else
    perform internal.photo_attempt(viewer,'cancel',20);
    insert into internal.photo_operations(owner,operation) values(viewer,operation) returning * into entry;
  end if;
  return internal.photo_upload_state(entry);
end $$;

create or replace function public.photo_delete(post uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from public.photo_posts p where p.id=post and p.owner=internal.photo_actor();
end $$;
drop trigger photo_check_cancelled on public.photo_posts;
drop function internal.photo_check_cancelled();
create or replace function internal.photo_reap() returns integer
language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
  delete from public.photo_posts where published_at is null and created_at<now()-interval '24 hours';
  get diagnostics removed=row_count;
  return removed;
end $$;

create or replace function public.photo_claim(post uuid, image uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); entry public.photo_images; published timestamptz;
begin
  select p.published_at into published from public.photo_posts p where p.id=post and p.owner=viewer for update;
  if not found then raise insufficient_privilege; end if;
  select * into entry from public.photo_images where id=image and post_id=post for update;
  if not found then raise insufficient_privilege; end if;
  if entry.ready then return '{"ready":true}'; end if;
  if published is not null or entry.source_sha256 is null then raise insufficient_privilege; end if;
  if entry.lease_until>clock_timestamp() then raise exception 'Image already processing' using errcode='23505'; end if;
  perform internal.photo_attempt(viewer,'process',12);
  update public.photo_images set lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes' where id=image
    returning * into entry;
  return jsonb_build_object('key',entry.lease,'bytes',entry.source_bytes,'hash',entry.source_sha256);
end $$;

-- Serialize the rolling-window decision per commenter and post. The guard
-- write also makes stale snapshots fail under repeatable read/serializable.
create table internal.photo_comment_guards (
  post_id uuid references public.photo_posts(id) on delete cascade,
  member uuid references public.members(id),
  primary key(post_id,member)
);
alter table internal.photo_comment_guards enable row level security;
revoke all on internal.photo_comment_guards from public,anon,authenticated;
create index photo_comments_rate on public.photo_comments(post_id,member,created_at);
create or replace function public.photo_engage(post uuid, operation text, enabled boolean default true, message text default null)
returns void language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor(); observed_at timestamptz;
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
    insert into internal.photo_comment_guards values(post,viewer)
      on conflict(post_id,member) do update set member=excluded.member;
    observed_at:=clock_timestamp();
    if (select count(*) from public.photo_comments where post_id=post and member=viewer
        and created_at>observed_at-interval '1 minute')>=5 then
      raise exception 'Comment rate limit' using errcode='54000';
    end if;
    insert into public.photo_comments(post_id,member,body,created_at)
      values(post,viewer,btrim(message),observed_at);
  else raise invalid_parameter_value;
  end if;
end $$;

revoke all on function public.photo_reserve(uuid,text,public.photo_category,public.profile_scope,integer[],text[]),
  public.photo_uploads(uuid),public.photo_discard(uuid) from public,anon,authenticated;
grant execute on function public.photo_reserve(uuid,text,public.photo_category,public.profile_scope,integer[],text[]),
  public.photo_uploads(uuid),public.photo_discard(uuid) to authenticated;
