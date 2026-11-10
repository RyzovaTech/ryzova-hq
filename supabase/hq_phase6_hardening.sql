-- Ryzova HQ Phase 6 · apply AFTER hq_phase1_schema.sql.
-- Preferred on a dedicated HQ project. Founder explicitly authorized an audited
-- shared ModiSquad/DevCanvas project on 2026-11-10 (documented in
-- docs/PHASE6_SHARED_MODISQUAD_HQ_MIGRATION.md).
-- NEVER apply to E-Pen, unrelated apps, or an unconfirmed shared Supabase project.
-- Shared Auth, DevCanvas schemas, and DevCanvas RPCs must NOT be modified.
-- Admin-reviewed SQL; DO NOT execute automatically on production.
--
-- Stage 1: safe bounds for the versioned document sync envelope.
alter table public.hq_documents
  add constraint hq_documents_payload_size_limit
  check (octet_length(payload::text) <= 8388608);
-- The snapshot record size remains 8 MiB maximum. Export and archive older
-- history before making structural changes; do not remove this cap casually.

-- Stage 2: private append-only audit/recovery history. Unexposed schema.
create schema if not exists hq_private;
revoke all on schema hq_private from PUBLIC, anon, authenticated;
create table if not exists hq_private.document_history (
  owner_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null check (revision >= 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  replaced_at timestamptz not null default now(),
  replaced_by uuid,
  primary key (owner_id, revision)
);
create index if not exists hq_document_history_replaced_at_idx
  on hq_private.document_history (replaced_at desc);
alter table hq_private.document_history enable row level security;
alter table hq_private.document_history force row level security;
revoke all on table hq_private.document_history from PUBLIC, anon, authenticated;
-- Deliberately no client SELECT/INSERT/UPDATE/DELETE policies on this table.
-- Historical versions may only be inspected or restored by an administrator,
-- after the identity and a recovery ticket are verified.

-- SECURITY DEFINER is necessary because the invoking authenticated role must
-- NEVER receive a direct INSERT or SELECT grant on protected history. The
-- function is in a private schema not exposed by PostgREST, has a locked empty
-- search_path and no user-controlled arguments, and runs only as a trigger.
create or replace function hq_private.archive_document_before_replace()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into hq_private.document_history
    (owner_id, revision, payload, replaced_at, replaced_by)
  values
    (old.owner_id, old.revision, old.payload, now(), auth.uid());
  return new;
end;
$$;
revoke all on function hq_private.archive_document_before_replace()
  from PUBLIC, anon, authenticated;
drop trigger if exists hq_document_archive_on_update on public.hq_documents;
create trigger hq_document_archive_on_update
  after update on public.hq_documents
  for each row
  execute function hq_private.archive_document_before_replace();

-- The existing hq_document_revision BEFORE UPDATE trigger remains the only
-- revision writer and must NOT be removed. Owner/AAL2 RLS still applies on
-- public.hq_documents and public.hq_members.
-- No audit-history write privilege is granted to browsers. This is a
-- protected revision snapshot, NOT a replacement for a scheduled Postgres
-- physical backup or independently tested point-in-time recovery.
