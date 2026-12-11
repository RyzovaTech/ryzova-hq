-- HQ5 candidate: review and test on disposable Supabase before applying to ryzova-core.
-- Fail if schema already exists; never take over existing objects.
begin;
create schema hq;
revoke all on schema hq from public, anon, authenticated, service_role;

-- Exactly two possible membership slots. No members provisioned by this migration.
create table hq.members (
  slot smallint primary key check (slot in (1,2)),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table hq.members enable row level security;
revoke all on hq.members from public, anon, authenticated, service_role;
grant select on hq.members to authenticated;
create policy hq_member_self on hq.members for select to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()->>'aal') = 'aal2');

-- A versioned single-company aggregate preserves the current domain shape while
-- allowing compare-and-swap writes and atomic sheet batches. Not a normalized ledger.
create table hq.workspace (
  id smallint primary key check (id=1),
  revision integer not null default 0 check (revision>=0),
  payload jsonb not null check (
    jsonb_typeof(payload)='object'
    and payload ?& array['version','company','reportingCurrency','currencies','rates','businessUnits','categories','accounts','transactions','recurring','budgets','productCategories','products','metrics','valuations','projects','tasks','milestones','goals','notes','links','activity','charts','invites','notifications','ui']
    and pg_column_size(payload)<= 8388608
    and jsonb_typeof(payload->'transactions')='array'
    and jsonb_typeof(payload->'products')='array'
    and jsonb_typeof(payload->'projects')='array'
    and payload->>'reportingCurrency' in ('USD','LKR')
  ),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table hq.workspace enable row level security;
revoke all on hq.workspace from public, anon, authenticated, service_role;
grant select on hq.workspace to authenticated;
grant insert(id,revision,payload),update(revision,payload) on hq.workspace to authenticated;
create policy hq_workspace_read on hq.workspace for select to authenticated
 using (exists(select 1 from hq.members m where m.user_id=(select auth.uid())));
create policy hq_workspace_insert on hq.workspace for insert to authenticated
 with check (revision=0 and exists(select 1 from hq.members m where m.user_id=(select auth.uid())));
create policy hq_workspace_update on hq.workspace for update to authenticated
 using (exists(select 1 from hq.members m where m.user_id=(select auth.uid())))
 with check (exists(select 1 from hq.members m where m.user_id=(select auth.uid())));

-- Server-generated attribution. This trigger is invoker-only; users cannot write
-- attribution columns directly. Set NEW values without elevated SQL privileges.
create function hq.stamp_workspace() returns trigger language plpgsql
security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' and new.revision<>old.revision+1 then
    raise exception 'HQ revision conflict' using errcode='40001';
  end if;
  new.updated_at=now();
  new.updated_by=auth.uid();
  return new;
end;
$$;
revoke all on function hq.stamp_workspace() from public, anon, authenticated, service_role;
create trigger hq_stamp before insert or update on hq.workspace
 for each row execute function hq.stamp_workspace();

grant usage on schema hq to authenticated;
-- No exposed-schema settings or shared auth settings modified.
-- HQ6 must explicitly configure API exposure, provision both members, and test
-- negative access, MFA, revocation, concurrent edits and storage policies.
commit;
