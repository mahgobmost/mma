-- A theme the merchant can edit without touching the page that serves it.
--
-- The theme used to live inside `landing_pages.body` — the same JSONB that carries the slug, the
-- sections and the shipping table. Writing a colour there risked the whole storefront, and a merchant
-- experimenting with a palette was one mistake away from a shop that does not resolve. So the theme
-- gets its own row.
--
-- Two tables, not one, because row-level security is a row filter and not a column filter: the visitor
-- must be able to read the published theme and must never be able to read the draft. Keeping them in
-- separate rows makes that a property of the schema instead of a promise in the code.
begin;

create table if not exists store_theme (
  store_id uuid primary key references landing_pages(id) on delete cascade,
  -- What the visitor's browser gets. Written only by a publish.
  published jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists store_theme_draft (
  store_id uuid primary key references landing_pages(id) on delete cascade,
  draft jsonb not null default '{}'::jsonb,
  -- The last twenty states of the draft, newest first. Undo pops this; it never rewrites what is live.
  history jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table store_theme enable row level security;
alter table store_theme_draft enable row level security;

-- The storefront is opened with no session, so the published theme has to be readable without one.
drop policy if exists store_theme_public_read on store_theme;
create policy store_theme_public_read on store_theme for select to anon, authenticated using (true);

drop policy if exists store_theme_member_write on store_theme;
create policy store_theme_member_write on store_theme for all to authenticated
  using (exists (select 1 from landing_pages p where p.id = store_id and is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from landing_pages p where p.id = store_id and is_workspace_member(p.workspace_id)));

drop policy if exists store_theme_draft_member on store_theme_draft;
create policy store_theme_draft_member on store_theme_draft for all to authenticated
  using (exists (select 1 from landing_pages p where p.id = store_id and is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from landing_pages p where p.id = store_id and is_workspace_member(p.workspace_id)));

grant select on store_theme to anon, authenticated;
grant insert, update, delete on store_theme to authenticated;
grant select, insert, update, delete on store_theme_draft to authenticated;

-- One-time carry-over: whatever theme the page already carries becomes the published theme, so no shop
-- changes its look on the day this lands.
insert into store_theme (store_id, published)
select p.id, (p.body -> 'theme')
  from landing_pages p
 where p.body ? 'theme'
   and jsonb_typeof(p.body -> 'theme') = 'object'
on conflict (store_id) do nothing;

commit;
