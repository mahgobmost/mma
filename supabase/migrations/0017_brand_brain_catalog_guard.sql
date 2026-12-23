-- 0017_brand_brain_catalog_guard — a field key that is not in the catalogue is refused.
--
-- The proposals table already refuses an unknown field (0015). The fields table did not,
-- so a writer could create a key that exists nowhere in the catalogue: `market.sophistication`
-- next to the real `audience.sophistication`. That is how a second source of truth starts,
-- and the screen reads catalogue keys, so the value would simply never be seen.
--
-- The refusal names the wrong key and the nearest real one, because a refusal without a
-- named reason just moves the guessing to the person reading it.
--
-- Rollback: supabase/rollbacks/0017_brand_brain_catalog_guard.sql

create or replace function guard_brand_brain_field_key() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_exists boolean;
  v_suggestion text;
begin
  select exists (
    select 1 from brand_brain_field_defs d
    where d.section_key = new.section_key and d.field_key = new.field_key
  ) into v_exists;

  if v_exists then
    return new;
  end if;

  -- The same field_key under another section is the most likely mistake, and it is the
  -- one that actually happened: market.sophistication instead of audience.sophistication.
  select d.section_key || '.' || d.field_key into v_suggestion
  from brand_brain_field_defs d
  where d.field_key = new.field_key
  order by d.section_key
  limit 1;

  if v_suggestion is null then
    raise exception 'unknown_brand_brain_field: %.% — المفتاح مش في كتالوج الحقول، ومفيش مفتاح قريب بنفس الاسم',
      new.section_key, new.field_key;
  end if;

  raise exception 'unknown_brand_brain_field: %.% — أقرب مفتاح في الكتالوج: %',
    new.section_key, new.field_key, v_suggestion;
end $$;

create trigger brand_brain_fields_catalog_guard
  before insert or update of section_key, field_key on brand_brain_fields
  for each row execute function guard_brand_brain_field_key();
