-- Per-organization settings and API keys.
--
-- The spec's Organizations object asks for AI Settings, API Keys, Budgets and Templates on each
-- organization, and its Security section says secrets are never exposed. So a key is stored as a
-- SHA-256 hash plus a short prefix for identification: the screen can show "bma_7f3a…" and the
-- person who created the key sees the full value once, in the response that created it.
begin;

create table if not exists organization_settings (
  organization_id uuid primary key references organizations(id) on delete cascade,
  ai_model_deep text,
  ai_model_cheap text,
  monthly_token_budget bigint,
  tokens_used bigint not null default 0,
  templates jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists organization_api_keys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  label text not null,
  prefix text not null,
  hash text not null unique,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists organization_api_keys_org_idx on organization_api_keys (organization_id, created_at desc);

alter table organization_settings enable row level security;
alter table organization_api_keys enable row level security;
grant select, insert, update, delete on organization_settings to authenticated;
grant select, insert, update, delete on organization_api_keys to authenticated;

drop policy if exists organization_settings_read on organization_settings;
create policy organization_settings_read on organization_settings for select to authenticated
  using (is_org_member(organization_id));

drop policy if exists organization_settings_write on organization_settings;
create policy organization_settings_write on organization_settings for all to authenticated
  using (has_permission(organization_id, 'org.manage'))
  with check (has_permission(organization_id, 'org.manage'));

-- A key's hash is readable by the org so the screen can list prefixes; the hash is one-way, so a
-- reader cannot use it to call the API.
drop policy if exists organization_api_keys_read on organization_api_keys;
create policy organization_api_keys_read on organization_api_keys for select to authenticated
  using (is_org_member(organization_id));

drop policy if exists organization_api_keys_write on organization_api_keys;
create policy organization_api_keys_write on organization_api_keys for all to authenticated
  using (has_permission(organization_id, 'org.manage'))
  with check (has_permission(organization_id, 'org.manage'));

commit;
