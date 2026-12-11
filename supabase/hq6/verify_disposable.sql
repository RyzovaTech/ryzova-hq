\set ON_ERROR_STOP on
\ir ../hq5/verify_disposable.sql
-- Extend the disposable auth stub; never execute on a real project.
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create or replace function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('aal',current_setting('request.jwt.claim.aal',true),'session_id',current_setting('request.jwt.claim.session_id',true)) $$;
insert into auth.sessions values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',null),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002',null),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000003',null);
insert into hq.members(slot,user_id) values(1,'00000000-0000-0000-0000-000000000001');
\ir 002_security_candidate.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claim.aal','aal2',false);
select set_config('request.jwt.claim.session_id','10000000-0000-0000-0000-000000000002',false);
do $$ begin
 if not hq_guard.allowed() or (select count(*) from hq.workspace)<>1 then raise exception 'Member with active MFA session blocked'; end if;
 begin update hq.workspace set revision=3,payload=jsonb_set(payload,'{accounts}','null'); raise exception 'Invalid payload accepted'; exception when check_violation then null; end;
 begin update hq.workspace set revision=3,payload=jsonb_set(payload,'{transactions}','[{"id":"bad","amountMinor":-1}]'); raise exception 'Invalid transaction accepted'; exception when check_violation then null; end;
 update hq.workspace set revision=3,payload=jsonb_set(jsonb_set(payload,'{accounts}','[{"id":"a"}]'),'{businessUnits}','[{"id":"bu"}]');
 update hq.workspace set revision=4,payload=jsonb_set(payload,'{transactions}','[{"id":"t","type":"income","status":"paid","currency":"USD","date":"2026-12-11","amountMinor":100,"reportingAmountMinor":100,"fxRate":1,"accountId":"a","businessUnitId":"bu","description":"fixture"}]');
 if (select count(*) from hq.revision_audit)<>2 then raise exception 'Audit not written'; end if;
 if (select actor from hq.revision_audit where revision=4) is distinct from auth.uid() then raise exception 'Audit actor wrong'; end if;
 begin update hq.workspace set revision=5,payload=jsonb_set(payload,'{transactions,0,reportingAmountMinor}','999'); raise exception 'Invalid FX accepted'; exception when check_violation then null; end;
 begin delete from hq.revision_audit; raise exception 'Audit deletion permitted'; exception when insufficient_privilege then null; end;
 begin update hq.revision_audit set ledger_count=0; raise exception 'Audit mutation permitted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.session_id','10000000-0000-0000-0000-000000000001',false);
do $$ begin if hq_guard.allowed() or exists(select 1 from hq.workspace) then raise exception 'Foreign session accepted'; end if; end $$;
select set_config('request.jwt.claim.session_id','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claim.aal','aal1',false);
do $$ begin if hq_guard.allowed() or exists(select 1 from hq.revision_audit) then raise exception 'MFA bypass'; end if; end $$;
select set_config('request.jwt.claim.aal','aal2',false);
reset role;
delete from auth.sessions where id='10000000-0000-0000-0000-000000000002';
set role authenticated;
do $$ begin if hq_guard.allowed() or exists(select 1 from hq.workspace) then raise exception 'Revoked session accepted'; end if; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select set_config('request.jwt.claim.session_id','10000000-0000-0000-0000-000000000003',false);
do $$ begin if hq_guard.allowed() or exists(select 1 from hq.workspace) then raise exception 'Third account accepted'; end if; end $$;
reset role;
select 'HQ6 fixture passed' as result;

-- Stub shared Storage catalog and deliberately broad legacy policies.
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
create table storage.objects(id integer primary key,bucket_id text references storage.buckets(id),name text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated;
grant select,insert,update,delete on storage.objects to anon,authenticated;
create policy broad_legacy on storage.objects for all to anon,authenticated using (true) with check (true);
insert into storage.buckets values('other-product','other-product',false,262144,array['image/png']);
\ir 003_private_assets_candidate.sql
insert into storage.objects values(1,'hq-assets','private.png'),(2,'other-product','existing.png');
set role anon;
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='hq-assets') or not exists(select 1 from storage.objects where bucket_id='other-product') then raise exception 'Anon bucket isolation failed'; end if;
 begin insert into storage.objects values(3,'hq-assets','bad');raise exception 'Anon write permitted'; exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select set_config('request.jwt.claim.session_id','10000000-0000-0000-0000-000000000003',false);
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='hq-assets') then raise exception 'Nonmember asset exposure';end if;
 begin insert into storage.objects values(3,'hq-assets','bad');raise exception 'Nonmember asset write permitted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claim.session_id','10000000-0000-0000-0000-000000000001',false);
do $$ begin
 if not exists(select 1 from storage.objects where bucket_id='hq-assets') then raise exception 'Authorized member asset access blocked';end if;
 insert into storage.objects values(4,'hq-assets','member.png');
 update storage.objects set name='updated.png' where id=4;
 delete from storage.objects where id=4;
end $$;
reset role;
select 'HQ6 storage policy fixture passed' as result;
