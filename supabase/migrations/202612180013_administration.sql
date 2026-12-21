create schema editorial;
revoke all on schema editorial from public,anon,authenticated;
create table editorial.announcements (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(title) between 1 and 120),
 body text not null check(length(body) between 1 and 4000),
 audience text not null check(audience in ('public','campus')),
 publish_at timestamptz not null check(isfinite(publish_at)),
 retracted boolean not null default false
);
create table editorial.club (
 singleton boolean primary key default true check(singleton),
 about text not null check(length(about) between 1 and 4000),
 committee text not null check(length(committee) between 1 and 3000),
 contact text not null check(length(contact) between 1 and 1000)
);
create table editorial.features (
 post uuid primary key references public.photo_posts on delete cascade,
 kind text not null check(kind in ('featured','capture')),
 day date not null
);
create unique index editorial_daily_capture on editorial.features(day) where kind='capture';
create table editorial.reports (
 id uuid primary key default gen_random_uuid(),
 reporter uuid not null references public.members,
 post uuid not null,
 comment uuid,
 reason text not null check(length(reason) between 1 and 500),
 created timestamptz not null default clock_timestamp(),
 resolved boolean not null default false,
 unique nulls not distinct(reporter,post,comment)
);
create index editorial_report_rate on editorial.reports(reporter,created);
create table editorial.audit (
 id bigint generated always as identity primary key,
 actor uuid not null references public.members,
 action text not null,
 target uuid,
 reason text,
 created timestamptz not null default clock_timestamp()
);
alter table public.photo_posts add column feature_consent boolean not null default false,
 add column moderated boolean not null default false;
alter table public.photo_comments add column moderated boolean not null default false;
do $$
declare relation text;
begin
 for relation in select tablename from pg_tables where schemaname='editorial' loop
   execute format('alter table editorial.%I enable row level security',relation);
 end loop;
end $$;
revoke all on all tables in schema editorial from public,anon,authenticated;

create or replace function internal.photo_visible(p public.photo_posts,viewer uuid,public_only boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select p.published_at is not null and not p.moderated and internal.active_member(p.owner)
 and case when public_only then p.visibility='public'
          else p.visibility='public' or p.owner=viewer or (viewer is not null and p.visibility='campus') end
$$;
create or replace function public.photo_thread(post uuid) returns setof jsonb language sql stable security definer set search_path='' as $$
 with viewer as (select internal.actor() as id)
 select jsonb_build_object('id',c.id,'body',c.body,'created',c.created_at,'author',
   case when a.visibility='public' or a.id=v.id or (a.visibility='campus' and v.id is not null) then a.display_name end)
 from public.photo_comments c join public.photo_posts p on p.id=c.post_id
 join public.profiles a on a.id=c.member cross join viewer v
 where c.post_id=post and not c.moderated and internal.photo_visible(p,v.id) and internal.active_member(c.member)
 order by c.created_at desc,c.id desc limit 30
$$;

create function public.editorial_read(scope text, page integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid:=internal.actor();
begin
 if page is null or page not between 0 and 10000 then raise invalid_parameter_value; end if;
 if scope='admin' then
  if not internal.is_admin() then raise insufficient_privilege; end if;
  return jsonb_build_object(
   'announcements',(select coalesce(jsonb_agg(x),'[]') from (select * from editorial.announcements order by publish_at desc,id limit 21 offset page*20) x),
   'reports',(select coalesce(jsonb_agg(x),'[]') from (select id,post,comment,reason,created,resolved from editorial.reports order by resolved,created,id limit 21 offset page*20) x),
   'audit',(select coalesce(jsonb_agg(x),'[]') from (select action,target,reason,created from editorial.audit order by id desc limit 20) x),
   'club',(select to_jsonb(c)-'singleton' from editorial.club c),
   'features',(select coalesce(jsonb_agg(x),'[]') from (select * from editorial.features order by day desc,post limit 21 offset page*20) x),
   'stats',jsonb_build_object('Members',(select count(*) from public.members),
    'Photographs',(select count(*) from public.photo_posts where published_at is not null and not moderated),
    'Contests',(select count(*) from competition.contests),
    'Open reports',(select count(*) from editorial.reports where not resolved))
  );
 end if;
 if scope not in ('public','campus') or scope is null then raise invalid_parameter_value; end if;
 if scope='campus' and viewer is null then raise insufficient_privilege; end if;
 return jsonb_build_object(
  'announcements',(select coalesce(jsonb_agg(x),'[]') from (
    select id,title,body,audience,publish_at from editorial.announcements
    where not retracted and publish_at<=statement_timestamp() and (audience='public' or scope='campus')
    order by publish_at desc,id limit 21 offset page*20) x),
  'club',(select to_jsonb(c)-'singleton' from editorial.club c),
  'features',(select coalesce(jsonb_agg(x),'[]') from (
    select f.post,f.kind,f.day from editorial.features f join public.photo_posts p on p.id=f.post
    where p.feature_consent and internal.photo_visible(p,null,true)
     and (f.kind='featured' or f.day=(statement_timestamp() at time zone 'Asia/Kolkata')::date)
    order by (f.kind='capture') desc,f.day desc,f.post limit 3) x),
  'results',(select coalesce(jsonb_agg(x),'[]') from (
    select id,name from competition.contests where published_at is not null order by published_at desc,id limit 3) x)
 );
end $$;

create function public.editorial_write(action text, payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare viewer uuid:=internal.actor(); target uuid:=(payload->>'id')::uuid;
 parent uuid:=(payload->>'post')::uuid; comment_id uuid:=(payload->>'comment')::uuid;
 reason_text text:=btrim(payload->>'reason'); report editorial.reports;
begin
 if viewer is null then raise insufficient_privilege; end if;
 if action='feature_consent' then
  update public.photo_posts set feature_consent=(payload->>'enabled')::boolean
   where id=target and owner=viewer and published_at is not null;
  if not found then raise insufficient_privilege; end if;
  if payload->'enabled'='false'::jsonb then delete from editorial.features where post=target; end if;
  return;
 end if;
 if action='report' then
  update public.members set joined_at=joined_at where id=viewer;
  if internal.actor() is distinct from viewer then raise insufficient_privilege; end if;
  if not exists(select 1 from public.photo_posts p where p.id=parent and internal.photo_visible(p,viewer))
   or (comment_id is not null and not exists(select 1 from public.photo_comments c
     where c.id=comment_id and c.post_id=parent and not c.moderated and internal.active_member(c.member)))
  then raise insufficient_privilege; end if;
  if (select count(*) from editorial.reports where reporter=viewer and created>clock_timestamp()-interval '1 hour')>=20
  then raise program_limit_exceeded; end if;
  insert into editorial.reports(reporter,post,comment,reason) values(viewer,parent,comment_id,reason_text) on conflict do nothing;
  return;
 end if;
 if not internal.is_admin() then raise insufficient_privilege; end if;
 case action
 when 'announcement' then
  if target is null then
    insert into editorial.announcements(title,body,audience,publish_at)
     values(btrim(payload->>'title'),btrim(payload->>'body'),payload->>'audience',(payload->>'publish_at')::timestamptz)
     returning id into target;
  else
    update editorial.announcements set title=btrim(payload->>'title'),body=btrim(payload->>'body'),
     audience=payload->>'audience',publish_at=(payload->>'publish_at')::timestamptz where id=target and not retracted;
    if not found then raise check_violation; end if;
  end if;
 when 'retract' then
  update editorial.announcements set retracted=true where id=target and not retracted;
  if not found then raise check_violation; end if;
 when 'club' then
  insert into editorial.club(about,committee,contact)
   values(btrim(payload->>'about'),btrim(payload->>'committee'),btrim(payload->>'contact'))
   on conflict(singleton) do update set about=excluded.about,committee=excluded.committee,contact=excluded.contact;
 when 'feature' then
  perform 1 from public.photo_posts p where p.id=target and p.feature_consent and internal.photo_visible(p,null,true) for update;
  if not found then raise insufficient_privilege; end if;
  insert into editorial.features values(target,payload->>'kind',coalesce(nullif(payload->>'day','')::date,(clock_timestamp() at time zone 'Asia/Kolkata')::date))
   on conflict(post) do update set kind=excluded.kind,day=excluded.day;
 when 'unfeature' then delete from editorial.features where post=target;
 when 'hide','dismiss','restore' then
  if reason_text is null or length(reason_text) not between 1 and 500 then raise invalid_parameter_value; end if;
  select * into report from editorial.reports where id=target for update;
  if not found or (report.resolved and action<>'restore') or (not report.resolved and action='restore') then raise check_violation; end if;
  if action<>'dismiss' then
   if report.comment is null then update public.photo_posts set moderated=(action='hide') where id=report.post;
   else update public.photo_comments set moderated=(action='hide') where id=report.comment;
   end if;
  end if;
  update editorial.reports set resolved=true where id=target;
 else raise invalid_parameter_value;
 end case;
 insert into editorial.audit(actor,action,target,reason) values(viewer,action,target,reason_text);
end $$;
revoke all on function public.editorial_read(text,integer),public.editorial_write(text,jsonb) from public,anon,authenticated;
grant execute on function public.editorial_read(text,integer) to anon,authenticated;
grant execute on function public.editorial_write(text,jsonb) to authenticated;

create function public.editorial_photograph(post_id uuid) returns setof jsonb
language sql stable security definer set search_path='' as $$
 select photo from public.photo_feed(public_only=>true,post_filter=>post_id) photo
 where exists(select 1 from editorial.features f join public.photo_posts p on p.id=f.post
  where f.post=post_id and p.feature_consent
  and (f.kind='featured' or f.day=(statement_timestamp() at time zone 'Asia/Kolkata')::date))
$$;
revoke all on function public.editorial_photograph(uuid) from public;
grant execute on function public.editorial_photograph(uuid) to anon,authenticated;
