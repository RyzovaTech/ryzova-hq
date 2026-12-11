\set ON_ERROR_STOP on
\ir ../hq6/verify_disposable.sql
\ir 004_ledger_history_candidate.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claim.session_id','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claim.aal','aal2',false);
do $$ begin
 if not hq_guard.allowed() then raise exception 'Fixture member blocked'; end if;
 begin update hq.workspace set revision=5,payload=jsonb_set(payload,'{transactions}','[]');raise exception 'Ledger deletion allowed';exception when check_violation then null;end;
 begin update hq.workspace set revision=5,payload=jsonb_set(payload,'{reportingCurrency}','"LKR"');raise exception 'Currency downgrade allowed';exception when check_violation then null;end;
 update hq.workspace set revision=5,payload=jsonb_set(payload,'{transactions,0,status}','"cancelled"');
 if (select previous_record->>'status' from hq.ledger_history where revision=5 and transaction_id='t') is distinct from 'paid' then raise exception 'Previous ledger state not retained';end if;
 if (select current_record->>'status' from hq.ledger_history where revision=5 and transaction_id='t') is distinct from 'cancelled' then raise exception 'Cancellation not captured';end if;
 begin delete from hq.ledger_history;raise exception 'History deletion permitted';exception when insufficient_privilege then null;end;
 update hq.workspace set revision=6;
 if (select count(*) from hq.ledger_history)<>1 then raise exception 'Unchanged records duplicated';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select set_config('request.jwt.claim.session_id','10000000-0000-0000-0000-000000000003',false);
do $$ begin if exists(select 1 from hq.ledger_history) then raise exception 'Nonmember history exposure';end if;end $$;
reset role;
select 'HQ9 ledger history fixture passed' as result;
