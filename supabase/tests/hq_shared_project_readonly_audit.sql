-- Ryzova HQ + DevCanvas shared-project read-only preservation audit.
-- This script is deliberately NON-DESTRUCTIVE. Run on reused Modisquad project only.
-- Does not replace live MFA/RLS impersonation tests.
begin read only;
do $$
declare old_count int;
begin
 if to_regclass('public.shops') is null or to_regclass('public.profiles') is null or
    to_regclass('public.categories') is null or to_regclass('public.seller_channels') is null then
   raise exception 'At least one explicitly protected public table is missing';
 end if;
 if to_regclass('devcanvas.projects') is null or to_regclass('devcanvas.project_revisions') is null or
    to_regclass('devcanvas.entitlements') is null or to_regclass('devcanvas.usage_events') is null then
   raise exception 'At least one DevCanvas table is missing';
 end if;
 if to_regclass('public.hq_members') is null or to_regclass('public.hq_documents') is null or
    to_regclass('hq_private.document_history') is null then
   raise exception 'At least one HQ table is missing';
 end if;
 select count(*) into old_count from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind='r' and c.relname not in
 ('shops','profiles','categories','seller_channels','hq_members','hq_documents');
 if old_count <> 0 then raise exception 'Unexpected public legacy tables remain: %', old_count; end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and p.proname like 'devcanvas_cloud_%') <> 9 then
   raise exception 'DevCanvas public RPC function count changed';
 end if;
 if to_regprocedure('devcanvas_internal.prepare_project_write()') is null or
    to_regprocedure('devcanvas_internal.record_project_revision()') is null or
    to_regprocedure('private.create_profile_for_new_user()') is null or
    to_regprocedure('public.hq_enforce_revision()') is null then
   raise exception 'Protected DevCanvas or shared Auth/HQ functions are missing';
 end if;
 if exists (select 1 from cron.job where jobname='modisquad-ebay-api-catalog-six-hour-sync') then
   raise exception 'Retired ModiSquad cron task is still running';
 end if;
 if exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and
   (policyname like 'modisquad%' or policyname in
    ('brand_media_public_approved_snapshot','layout_media_moderator_read','layout_media_public_approved',
     'shop_media_access','shop_media_admin_read','shop_media_remove','shop_media_upload'))) then
   raise exception 'Retired ModiSquad Storage policies still exist';
 end if;
 if exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname in ('public','devcanvas','hq_private') and
   c.relname in ('shops','profiles','categories','seller_channels','hq_members','hq_documents','projects','project_revisions','entitlements','usage_events','document_history')
   and c.relkind='r' and (not c.relrowsecurity or (n.nspname in ('public','hq_private') and c.relname in ('hq_members','hq_documents','document_history') and not c.relforcerowsecurity))) then
   raise exception 'RLS or forced RLS disabled on a protected table';
 end if;
end $$;
rollback;
