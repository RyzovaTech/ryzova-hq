-- Disposable PostgreSQL only. Stubs approximate Supabase JWT claims, not live Auth.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('aal',current_setting('request.jwt.claim.aal',true)) $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid(),auth.jwt() to authenticated;
\ir 001_workspace_candidate.sql
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
insert into hq.members(slot,user_id) values (1,'00000000-0000-0000-0000-000000000001'),(2,'00000000-0000-0000-0000-000000000002');
do $$ begin
  if has_schema_privilege('anon','hq','USAGE') or has_schema_privilege('service_role','hq','USAGE') then raise exception 'Unexpected schema grant'; end if;
  begin
    insert into hq.members(slot,user_id) values(3,'00000000-0000-0000-0000-000000000003');
    raise exception 'Third account slot permitted';
  exception when check_violation then null; end;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select set_config('request.jwt.claim.aal','aal2',false);
do $$ begin
 if exists(select 1 from hq.members) or exists(select 1 from hq.workspace) then raise exception 'Nonmember can read'; end if;
 begin insert into hq.workspace(id,revision,payload) values(1,0,'{}'); raise exception 'Nonmember can insert'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claim.aal','aal1',false);
do $$ begin
 if exists(select 1 from hq.members) then raise exception 'MFA bypass'; end if;
end $$;
select set_config('request.jwt.claim.aal','aal2',false);
insert into hq.workspace(id,revision,payload) values(1,0,'{"version":3,"company":{},"reportingCurrency":"USD","currencies":[],"rates":[],"businessUnits":[],"categories":[],"accounts":[],"transactions":[],"recurring":[],"budgets":[],"productCategories":[],"products":[],"metrics":[],"valuations":[],"projects":[],"tasks":[],"milestones":[],"goals":[],"notes":[],"links":[],"activity":[],"charts":[],"invites":[],"notifications":{},"ui":{}}');
do $$ begin
 if (select count(*) from hq.members)<>1 or (select count(*) from hq.workspace)<>1 then raise exception 'Authorized MFA access failed'; end if;
 if (select updated_by from hq.workspace) is distinct from auth.uid() then raise exception 'Attribution failed'; end if;
 begin update hq.workspace set revision=2; raise exception 'Revision bypass'; exception when serialization_failure then null; end;
 update hq.workspace set revision=1 where revision=0;
 if (select revision from hq.workspace)<>1 then raise exception 'Revision save failed'; end if;
 begin delete from hq.workspace; raise exception 'Delete grant present'; exception when insufficient_privilege then null; end;
 begin update hq.members set slot=2; raise exception 'Member edit grant present'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ begin
 if (select revision from hq.workspace)<>1 then raise exception 'Second member read failed'; end if;
 update hq.workspace set revision=2 where revision=1;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ begin
 if exists(select 1 from hq.workspace) then raise exception 'Nonmember sees persisted data'; end if;
 update hq.workspace set revision=3;
 if found then raise exception 'Nonmember can update'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claim.aal','aal1',false);
do $$ begin
 if exists(select 1 from hq.workspace) then raise exception 'AAL1 can read saved workspace'; end if;
end $$;
reset role;
delete from hq.members where slot=1;
set role authenticated;
select set_config('request.jwt.claim.aal','aal2',false);
do $$ begin
 if exists(select 1 from hq.workspace) then raise exception 'Revoked member still has access'; end if;
end $$;
reset role;
select 'HQ5 isolated permission fixture passed' as result;
