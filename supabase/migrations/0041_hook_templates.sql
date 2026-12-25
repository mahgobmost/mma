-- The template library: 57,600 templates extracted from the 200,009-hook library, of which the
-- ones with slots are the generation source. A template is a shape with blanks, not a sentence to
-- copy: the hook is written from the product's own words, and the gender of the product name picks
-- between the «ده» and «دي» versions.
begin;

create table if not exists hook_templates (
  id text primary key,
  template text not null,
  slots int not null default 0,
  slot_ratio numeric,
  words int,
  shape text,
  sections text[] not null default '{}'::text[],
  groups text[] not null default '{}'::text[],
  codes text[] not null default '{}'::text[],
  tags text[] not null default '{}'::text[],
  purpose text[] not null default '{}'::text[],
  n_hooks int,
  example text,
  top_fillers jsonb,
  source text not null default 'library',
  created_at timestamptz not null default now()
);

create index if not exists hook_templates_shape_idx on hook_templates (shape);
create index if not exists hook_templates_slots_idx on hook_templates (slots);
create index if not exists hook_templates_sections_idx on hook_templates using gin (sections);

create table if not exists vocab_values (
  id bigserial primary key,
  box text not null,
  value text not null,
  hits int not null default 0,
  created_at timestamptz not null default now(),
  unique (box, value)
);

create index if not exists vocab_values_box_idx on vocab_values (box, hits desc);

alter table hook_templates enable row level security;
alter table vocab_values enable row level security;

drop policy if exists hook_templates_all on hook_templates;
create policy hook_templates_all on hook_templates for all to authenticated
  using (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null))
  with check (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null));

drop policy if exists vocab_values_all on vocab_values;
create policy vocab_values_all on vocab_values for all to authenticated
  using (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null))
  with check (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null));

commit;
