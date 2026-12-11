-- HA2 read-only preflight; no company records, credentials or user rows returned.
select current_database() as database_name,
 exists(select 1 from pg_namespace where nspname='hq') as hq_exists,
 exists(select 1 from pg_namespace where nspname='hq_guard') as hq_guard_exists,
 exists(select 1 from storage.buckets where id='hq-assets') as hq_assets_exists;
select table_schema,table_name,column_name,data_type
 from information_schema.columns
 where table_schema='auth' and table_name='sessions' and column_name in ('id','user_id','not_after')
 order by column_name;
select policyname,roles,permissive,cmd,qual,with_check
 from pg_policies where schemaname='storage' and tablename in ('objects','buckets') order by policyname;
select nspname from pg_namespace where nspname not like 'pg_%' and nspname<>'information_schema' order by nspname;
