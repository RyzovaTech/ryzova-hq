-- Ryzova HQ Phase 1 — owner-only tables and mandatory AAL2 RLS.
-- Preferred: a dedicated HQ Supabase project. On 2026-11-10 the founder approved a
-- SHARED ModiSquad/DevCanvas Supabase project after the free-project quota blocked a new one.
-- The shared-project migration is recorded in docs/PHASE6_SHARED_MODISQUAD_HQ_MIGRATION.md.
-- NEVER apply to E-Pen, unrelated apps or an unverified project.
-- Shared-project warning: DO NOT disable global public sign-ups or rotate shared Auth keys:
-- DevCanvas uses the same Auth instance. HQ users must be separately approved in hq_members
-- and use verified MFA/AAL2; never authorize HQ solely based on an authenticated session.
-- Auth users are created/selected only by a trusted admin; never let clients approve themselves.
--
-- After inviting/creating the owner in Auth -> Users, insert the exact auth.users.id
-- into hq_members from the privileged SQL editor, e.g.:
-- insert into public.hq_members (user_id, role, active)
-- select id, 'owner', true from auth.users where email = '<OWNER_EMAIL>';
-- IMPORTANT: review the resulting UUID before granting access.
--
create table if not exists public.hq_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner')),
  active boolean not null default false,
  approved_at timestamptz not null default now()
);

create table if not exists public.hq_documents (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  revision bigint not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists hq_documents_updated_at_idx on public.hq_documents (updated_at desc);

alter table public.hq_members enable row level security;
alter table public.hq_documents enable row level security;
alter table public.hq_members force row level security;
alter table public.hq_documents force row level security;

revoke all on table public.hq_members from anon, authenticated;
revoke all on table public.hq_documents from anon, authenticated;

-- Authenticated users can read ONLY their approved membership.
-- All access to HQ data additionally requires current AAL2 (verified TOTP MFA).
grant select on table public.hq_members to authenticated;
grant select, insert, update on table public.hq_documents to authenticated;

drop policy if exists "approved_member_can_read_self" on public.hq_members;
create policy "approved_member_can_read_self"
  on public.hq_members for select to authenticated
  using (
    user_id = (select auth.uid())
    and active = true
    and (select auth.jwt() ->> 'aal') = 'aal2'
  );

drop policy if exists "owner_can_read_document" on public.hq_documents;
create policy "owner_can_read_document"
  on public.hq_documents for select to authenticated
  using (
    owner_id = (select auth.uid())
    and (select auth.jwt() ->> 'aal') = 'aal2'
    and exists (
      select 1 from public.hq_members m
      where m.user_id = (select auth.uid()) and m.active = true and m.role = 'owner'
    )
  );

drop policy if exists "owner_can_create_document" on public.hq_documents;
create policy "owner_can_create_document"
  on public.hq_documents for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and revision = 0
    and (select auth.jwt() ->> 'aal') = 'aal2'
    and exists (
      select 1 from public.hq_members m
      where m.user_id = (select auth.uid()) and m.active = true and m.role = 'owner'
    )
  );

drop policy if exists "owner_can_update_document" on public.hq_documents;
create policy "owner_can_update_document"
  on public.hq_documents for update to authenticated
  using (
    owner_id = (select auth.uid())
    and (select auth.jwt() ->> 'aal') = 'aal2'
    and exists (
      select 1 from public.hq_members m
      where m.user_id = (select auth.uid()) and m.active = true and m.role = 'owner'
    )
  )
  with check (
    owner_id = (select auth.uid())
    and (select auth.jwt() ->> 'aal') = 'aal2'
    and exists (
      select 1 from public.hq_members m
      where m.user_id = (select auth.uid()) and m.active = true and m.role = 'owner'
    )
  );

-- This trigger protects optimistic concurrency:
-- only the database can increment revision and updated_at.
-- Trigger is ordinary plpgsql (not SECURITY DEFINER), and RLS still applies.
create or replace function public.hq_enforce_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Cannot change owner';
  end if;
  new.revision = old.revision + 1;
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.hq_enforce_revision() from public, anon, authenticated;

drop trigger if exists hq_document_revision on public.hq_documents;
create trigger hq_document_revision
before update on public.hq_documents
for each row execute function public.hq_enforce_revision();

-- Important: enable Supabase email auth, configure redirect URLs, disable open sign-up,
-- and bootstrap one manually approved owner. RLS deliberately denies any unapproved user.
