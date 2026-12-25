-- The reference library: 200,009 Arabic ad hooks, stored as data for retrieval, not as copy.
--
-- The owner's rule is that the library is a reference for the angle and the structure, never text
-- to be pasted: a generated hook that comes out close to a library line is rejected. So the table
-- keeps the line, a normalised form for matching, the section/category/stage/usage that came with
-- it, and a pattern key filled by the extraction pass that turns "this product" into a blank.
begin;

create table if not exists hook_library (
  id bigserial primary key,
  text_ar text not null,
  text_norm text not null,
  section text,
  category text,
  category_code text,
  stages text[] not null default '{}'::text[],
  usage text,
  pattern_key text,
  created_at timestamptz not null default now()
);

-- One row per normalised line: the library arrived de-duplicated and stays that way.
create unique index if not exists hook_library_norm_key on hook_library (text_norm);
create index if not exists hook_library_pattern_idx on hook_library (pattern_key);
create index if not exists hook_library_category_idx on hook_library (category);
create index if not exists hook_library_stage_idx on hook_library using gin (stages);
create index if not exists hook_library_norm_fts on hook_library using gin (to_tsvector('simple', text_norm));

alter table hook_library enable row level security;

-- Read for any signed-in user; writes only through the loader, which runs as the owner.
drop policy if exists hook_library_read on hook_library;
create policy hook_library_read on hook_library for select to authenticated using (true);

drop policy if exists hook_library_write on hook_library;
create policy hook_library_write on hook_library for all to authenticated
  using (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null))
  with check (exists (select 1 from memberships m where m.user_id = auth.uid() and m.deleted_at is null));

commit;
