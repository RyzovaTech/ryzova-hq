-- HA4 candidate. No changes to shared Auth configuration or other schemas.
begin;
-- Boolean only, tied to current request identity and session. No user-supplied UUID.
create function hq_guard.enrollment_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
 and coalesce(auth.jwt()->>'aal','') in ('aal1','aal2')
 and exists(select 1 from hq.members m where m.user_id=auth.uid())
 and exists(select 1 from auth.sessions s
   where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid()
   and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function hq_guard.enrollment_allowed() from public,anon,authenticated,service_role;
grant execute on function hq_guard.enrollment_allowed() to authenticated;
-- Only this invoker wrapper is callable through exposed hq. No table access at AAL1.
create function hq.enrollment_allowed() returns boolean
language sql stable security invoker set search_path='' as $$
 select hq_guard.enrollment_allowed()
$$;
revoke all on function hq.enrollment_allowed() from public,anon,authenticated,service_role;
grant execute on function hq.enrollment_allowed() to authenticated;
commit;
