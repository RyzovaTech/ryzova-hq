-- Read-only verification after migration; run only after all four migrations.
select c.relname as table_name,c.relrowsecurity as rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='hq' and c.relkind='r' order by c.relname;
select (select count(*) from hq.members) as members,
 (select count(*) from hq.workspace) as workspaces,
 (select count(*) from hq.revision_audit) as revisions,
 (select count(*) from hq.ledger_history) as ledger_history;
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='hq-assets';
select policyname,roles,permissive,cmd,qual,with_check from pg_policies
where schemaname='hq' or (schemaname='storage' and (policyname like 'hq_assets_%' or policyname='library_content_client_denial')) order by schemaname,policyname;
select n.nspname,p.proname,p.prosecdef,p.proconfig
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('hq','hq_guard') order by n.nspname,p.proname;
select tgname,tgenabled from pg_trigger where tgrelid='hq.workspace'::regclass and not tgisinternal order by tgname;
