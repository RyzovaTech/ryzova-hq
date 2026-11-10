-- Run READ-ONLY after applying the HQ schema/hardening on the authorized project.
-- This was executed successfully on the founder-approved shared ModiSquad/DevCanvas
-- project on 2026-11-10; see docs/PHASE6_SHARED_MODISQUAD_HQ_MIGRATION.md.
-- Never modify DevCanvas when running HQ validation.
-- This does not impersonate users or prove effective RLS; run the AAL test
-- matrix manually using separate anon/AAL1/non-owner/owner sessions.
begin read only;
do $$
declare missing_count integer;
begin
 select count(*) into missing_count
 from (values ('public','hq_members'),('public','hq_documents'),('hq_private','document_history')) expected(schema_name,table_name)
 left join pg_class c on c.relname=expected.table_name
 left join pg_namespace n on n.oid=c.relnamespace and n.nspname=expected.schema_name
 where c.oid is null or n.oid is null or not c.relrowsecurity or not c.relforcerowsecurity;
 if missing_count<>0 then
   raise exception 'HQ tables missing or RLS/force RLS disabled: %', missing_count;
 end if;
 if has_table_privilege('anon','public.hq_members','SELECT') or
    has_table_privilege('anon','public.hq_documents','SELECT') or
    has_table_privilege('authenticated','public.hq_members','INSERT,UPDATE,DELETE') or
    has_table_privilege('authenticated','hq_private.document_history','SELECT') or
    has_table_privilege('authenticated','hq_private.document_history','INSERT') then
   raise exception 'Unexpected direct table grant on protected HQ tables';
 end if;
 if has_schema_privilege('authenticated','hq_private','USAGE') or has_schema_privilege('anon','hq_private','USAGE') then
   raise exception 'Protected history schema unexpectedly exposed';
 end if;
 if not exists(select 1 from pg_trigger where tgname='hq_document_revision' and not tgisinternal) or
    not exists(select 1 from pg_trigger where tgname='hq_document_archive_on_update' and not tgisinternal) then
    raise exception 'Revision or history capture trigger missing';
 end if;
end $$;
rollback;
