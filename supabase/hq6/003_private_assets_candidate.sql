-- Apply only after inspecting existing shared storage policies and bucket names.
-- This candidate intentionally fails on bucket collision. It never changes other buckets.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('hq-assets','hq-assets',false,262144,array['image/png','image/jpeg','image/webp']);
-- Restrictive policies prevent pre-existing broad permissive policies from leaking HQ assets.
create policy hq_assets_anon_deny on storage.objects as restrictive for all to anon
 using (bucket_id<>'hq-assets') with check (bucket_id<>'hq-assets');
create policy hq_assets_member_gate on storage.objects as restrictive for all to authenticated
 using (bucket_id<>'hq-assets' or (select hq_guard.allowed()))
 with check (bucket_id<>'hq-assets' or (select hq_guard.allowed()));
create policy hq_assets_member_select on storage.objects for select to authenticated
 using (bucket_id='hq-assets' and (select hq_guard.allowed()));
create policy hq_assets_member_insert on storage.objects for insert to authenticated
 with check (bucket_id='hq-assets' and (select hq_guard.allowed()));
create policy hq_assets_member_update on storage.objects for update to authenticated
 using (bucket_id='hq-assets' and (select hq_guard.allowed()))
 with check (bucket_id='hq-assets' and (select hq_guard.allowed()));
create policy hq_assets_member_delete on storage.objects for delete to authenticated
 using (bucket_id='hq-assets' and (select hq_guard.allowed()));
commit;
