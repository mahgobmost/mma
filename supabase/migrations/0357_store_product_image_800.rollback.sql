-- 0357 (رجوع) — بيشيل عمود `image_800_url` **بس لو فاضي**.
--
-- الرجوع بيمسح عمود فيه بيانات تاجر (روابط النسخ المصغّرة اللي اترفعت)، فالقاعدة: لو فيه صف واحد
-- فيه قيمة، الرجوع بيقف ويقول السبب بدل ما يمسح. الصور نفسها في التخزين مابتتمسحش من هنا.
do $$
declare
  filled bigint;
begin
  select count(*) into filled from public.store_products where image_800_url is not null;
  if filled > 0 then
    raise exception 'rollback_refused: 0357 — فيه % صف فيه image_800_url؛ الرجوع بيمسح بيانات تاجر. امسح القيم الأول لو ده مقصود.', filled;
  end if;
  alter table public.store_products drop column if exists image_800_url;
end $$;
