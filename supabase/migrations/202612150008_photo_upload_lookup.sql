
-- Qualify the operation parameter against the operation ledger column.
create or replace function public.photo_uploads(operation uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare viewer uuid:=internal.photo_actor();
begin
  return coalesce((select jsonb_agg(internal.photo_upload_state(o) order by o.created_at desc)
    from internal.photo_operations o where o.owner=viewer and
      (case when photo_uploads.operation is not null then o.operation=photo_uploads.operation
       else exists(select 1 from public.photo_posts p where p.id=o.post_id and p.published_at is null) end)
  ),'[]'::jsonb);
end $$;
