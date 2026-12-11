-- HQ9 candidate; apply only after HQ5/6 and live review.
begin;
create table hq.ledger_history (
 revision integer not null references hq.revision_audit(revision),
 transaction_id text not null,
 previous_record jsonb,
 current_record jsonb not null,
 primary key(revision,transaction_id)
);
alter table hq.ledger_history enable row level security;
revoke all on hq.ledger_history from public,anon,authenticated,service_role;
grant select on hq.ledger_history to authenticated;
create policy hq_history_read on hq.ledger_history for select to authenticated using ((select hq_guard.allowed()));

create function hq_guard.protect_ledger_history() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.payload->>'reportingCurrency' is distinct from 'USD' then
   raise exception 'Private HQ requires USD reporting' using errcode='23514';
 end if;
 if tg_op='UPDATE' and exists(
   select 1 from jsonb_array_elements(old.payload->'transactions') t
   where not exists(select 1 from jsonb_array_elements(new.payload->'transactions') n where n->>'id'=t->>'id')
 ) then raise exception 'Ledger records must be cancelled, not deleted' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function hq_guard.protect_ledger_history() from public,anon,authenticated,service_role;
create trigger hq_protect_history before insert or update on hq.workspace for each row execute function hq_guard.protect_ledger_history();

-- Ordered after hq_audit (PostgreSQL fires same-kind triggers alphabetically).
create function hq_guard.capture_ledger_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not hq_guard.allowed() then raise exception 'HQ authorization required' using errcode='42501'; end if;
 insert into hq.ledger_history(revision,transaction_id,previous_record,current_record)
 select new.revision,n.value->>'id',o.value,n.value
 from jsonb_array_elements(new.payload->'transactions') n
 left join jsonb_array_elements(case when tg_op='INSERT' then '[]'::jsonb else old.payload->'transactions' end) o on o.value->>'id'=n.value->>'id'
 where n.value is distinct from o.value;
 return new;
end $$;
revoke all on function hq_guard.capture_ledger_history() from public,anon,authenticated,service_role;
create trigger hq_z_history after insert or update on hq.workspace for each row execute function hq_guard.capture_ledger_history();
commit;
