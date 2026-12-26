create or replace function events.poster_image(post_id uuid) returns uuid
language sql stable set search_path='' as $$
 select i.id
 from public.photo_posts p
 join public.photo_images i on i.post_id=p.id
 where p.id=$1
   and p.feature_consent
   and internal.photo_visible(p,null,true)
   and i.ready
 order by i.position
 limit 1
$$;

revoke all on function events.poster_image(uuid)
from public,anon,authenticated,tpc_photo_worker;
