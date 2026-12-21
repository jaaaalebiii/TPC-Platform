-- Keep the original M5 procedure private. The public wrapper narrows restores
-- without changing its established announcement, consent and report actions.
alter function public.editorial_write(text,jsonb) set schema editorial;
alter function editorial.editorial_write(text,jsonb) rename to write_legacy;
alter function public.editorial_read(text,integer) set schema editorial;
alter function editorial.editorial_read(text,integer) rename to read_legacy;
revoke all on function editorial.write_legacy(text,jsonb),editorial.read_legacy(text,integer)
 from public,anon,authenticated,tpc_photo_worker;

-- The latest moderation decision for this content must be this report's hide.
-- A dismissal never authorizes a restore, and another report's later hide wins.
create function editorial.restore_allowed(report_id uuid) returns boolean
language sql stable set search_path='' as $$
 select coalesce((select r.resolved
   and case when r.comment is null then p.moderated else c.moderated end
   and coalesce((select a.action='hide' and a.target=r.id
     from editorial.audit a join editorial.reports ar on ar.id=a.target
     where a.action in ('hide','restore') and ar.post=r.post
       and ar.comment is not distinct from r.comment
     order by a.id desc limit 1),false)
   from editorial.reports r
   left join public.photo_posts p on p.id=r.post
   left join public.photo_comments c on c.id=r.comment
   where r.id=report_id),false)
$$;
revoke all on function editorial.restore_allowed(uuid) from public,anon,authenticated,tpc_photo_worker;

create function public.editorial_write(action text,payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare target uuid; report editorial.reports;
begin
 if action='restore' then
   if not internal.is_admin() then raise insufficient_privilege; end if;
   target:=(payload->>'id')::uuid;
   select * into report from editorial.reports where id=target for update;
   if not found then raise check_violation; end if;
   if report.comment is null then
     perform 1 from public.photo_posts where id=report.post for update;
   else
     perform 1 from public.photo_comments where id=report.comment for update;
   end if;
   if not editorial.restore_allowed(target) then raise check_violation; end if;
 end if;
 perform editorial.write_legacy(action,payload);
end $$;

create function public.editorial_read(scope text,page integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 result:=editorial.read_legacy(scope,page);
 if scope='admin' then
   result:=jsonb_set(result,'{reports}',coalesce((
     select jsonb_agg(item.value||jsonb_build_object(
       'can_restore',editorial.restore_allowed((item.value->>'id')::uuid)) order by item.position)
     from jsonb_array_elements(result->'reports') with ordinality as item(value,position)
   ),'[]'::jsonb));
 end if;
 return result;
end $$;
revoke all on function public.editorial_write(text,jsonb),public.editorial_read(text,integer)
 from public,anon,authenticated,tpc_photo_worker;
grant execute on function public.editorial_write(text,jsonb) to authenticated;
grant execute on function public.editorial_read(text,integer) to anon,authenticated;
