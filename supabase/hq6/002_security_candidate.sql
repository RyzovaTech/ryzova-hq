-- HQ6 staged hardening; requires HQ5 candidate, verified Supabase auth schema.
begin;
create schema hq_guard;
revoke all on schema hq_guard from public, anon, authenticated, service_role;
grant usage on schema hq_guard to authenticated;

-- The only privileged authorization helper: no inputs, no dynamic SQL, checks
-- current signed request identity, MFA, current membership and active session.
create function hq_guard.allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
 and coalesce(auth.jwt()->>'aal','')='aal2'
 and exists(select 1 from hq.members m where m.user_id=auth.uid())
 and exists(select 1 from auth.sessions s
   where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid()
   and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function hq_guard.allowed() from public,anon,authenticated,service_role;
grant execute on function hq_guard.allowed() to authenticated;
alter policy hq_member_self on hq.members using (user_id=(select auth.uid()) and (select hq_guard.allowed()));
alter policy hq_workspace_read on hq.workspace using ((select hq_guard.allowed()));
alter policy hq_workspace_insert on hq.workspace with check (revision=0 and (select hq_guard.allowed()));
alter policy hq_workspace_update on hq.workspace using ((select hq_guard.allowed())) with check ((select hq_guard.allowed()));

-- Server-side aggregate validation, independent of the browser.
create function hq_guard.validate_payload() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
 k text; t jsonb; v numeric; fx numeric; r numeric;
begin
 if jsonb_typeof(new.payload->'version') is distinct from 'number'
 or jsonb_typeof(new.payload->'company') is distinct from 'object'
 or jsonb_typeof(new.payload->'ui') is distinct from 'object'
 or jsonb_typeof(new.payload->'notifications') is distinct from 'object' then
   raise exception 'Invalid workspace structure' using errcode='23514';
 end if;
 foreach k in array array['currencies','rates','businessUnits','categories','accounts','transactions','recurring','budgets','productCategories','products','metrics','valuations','projects','tasks','milestones','goals','notes','links','activity','charts','invites'] loop
   if jsonb_typeof(new.payload->k) is distinct from 'array' then
     raise exception 'Invalid collection: %',k using errcode='23514';
   end if;
   if k not in ('currencies') and exists(select 1 from jsonb_array_elements(new.payload->k) x where jsonb_typeof(x) is distinct from 'object' or coalesce(x->>'id','')='') then
     raise exception 'Missing record identifier: %',k using errcode='23514';
   end if;
   if k not in ('currencies') and exists(select 1 from jsonb_array_elements(new.payload->k) x group by x->>'id' having count(*)>1) then
     raise exception 'Duplicate identifier: %',k using errcode='23514';
   end if;
 end loop;
 for t in select value from jsonb_array_elements(new.payload->'transactions') loop
   if coalesce(t->>'type','') not in ('income','expense','refund','transfer','founder_contribution','founder_withdrawal','adjustment')
      or coalesce(t->>'status','') not in ('paid','pending','overdue','cancelled')
      or coalesce(t->>'currency','') not in ('USD','LKR')
      or coalesce(t->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or jsonb_typeof(t->'amountMinor') is distinct from 'number'
      or jsonb_typeof(t->'reportingAmountMinor') is distinct from 'number'
      or jsonb_typeof(t->'fxRate') is distinct from 'number'
      or coalesce(t->>'description','')='' then
       raise exception 'Invalid ledger entry' using errcode='23514';
   end if;
   perform (t->>'date')::date;
   v=(t->>'amountMinor')::numeric; fx=(t->>'fxRate')::numeric; r=(t->>'reportingAmountMinor')::numeric;
   if v<=0 or v<>trunc(v) or v>9007199254740991 or fx<=0 or fx>1000000
      or r<0 or r<>trunc(r) or r>9007199254740991
      or (t->>'currency'=new.payload->>'reportingCurrency' and fx<>1)
      or abs(r-round(v*fx))>0 then
      raise exception 'Invalid money or historical FX' using errcode='23514';
   end if;
   if not exists(select 1 from jsonb_array_elements(new.payload->'accounts') a where a->>'id'=t->>'accountId')
      or not exists(select 1 from jsonb_array_elements(new.payload->'businessUnits') a where a->>'id'=t->>'businessUnitId')
      or (t->>'productId' is not null and not exists(select 1 from jsonb_array_elements(new.payload->'products') a where a->>'id'=t->>'productId'))
      or (t->>'projectId' is not null and not exists(select 1 from jsonb_array_elements(new.payload->'projects') a where a->>'id'=t->>'projectId'))
      or (t->>'productId' is not null and t->>'projectId' is not null)
      or (t->>'type'='transfer' and (t->>'toAccountId' is null or t->>'toAccountId'=t->>'accountId' or not exists(select 1 from jsonb_array_elements(new.payload->'accounts') a where a->>'id'=t->>'toAccountId'))) then
      raise exception 'Invalid ledger linkage' using errcode='23514';
   end if;
 end loop;
 return new;
end $$;
revoke all on function hq_guard.validate_payload() from public,anon,authenticated,service_role;
create trigger hq_validate before insert or update on hq.workspace for each row execute function hq_guard.validate_payload();

-- Append-only revision audit for app roles; not immutable against DB owners.
create table hq.revision_audit (
 revision integer primary key,
 actor uuid not null,
 happened_at timestamptz not null default now(),
 operation text not null check(operation in ('INSERT','UPDATE')),
 previous_ledger_count integer not null,
 ledger_count integer not null
);
alter table hq.revision_audit enable row level security;
revoke all on hq.revision_audit from public,anon,authenticated,service_role;
grant select on hq.revision_audit to authenticated;
create policy hq_audit_read on hq.revision_audit for select to authenticated using ((select hq_guard.allowed()));
create function hq_guard.audit_revision() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not hq_guard.allowed() then raise exception 'HQ authorization required' using errcode='42501'; end if;
 insert into hq.revision_audit(revision,actor,operation,previous_ledger_count,ledger_count)
 values(new.revision,auth.uid(),tg_op,case when tg_op='INSERT' then 0 else jsonb_array_length(old.payload->'transactions') end,jsonb_array_length(new.payload->'transactions'));
 return new;
end $$;
revoke all on function hq_guard.audit_revision() from public,anon,authenticated,service_role;
create trigger hq_audit after insert or update on hq.workspace for each row execute function hq_guard.audit_revision();
commit;
