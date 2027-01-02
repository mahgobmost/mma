-- 0416 (رجوع) — بيشيل عمود `image_390_url` **بس لو فاضي**.
--
-- لو فيه صف فيه قيمة، الرجوع بيقف ويقول كام صف: مسح روابط صور تاجر مش حاجة يعملها rollback في صمت.
-- امسح القيم الأول لو ده مقصود.
do $do$
declare
  filled int;
begin
  select count(*) into filled from public.store_products where image_390_url is not null;
  if filled > 0 then
    raise exception 'rollback_refused: 0416 — فيه % صف فيه image_390_url؛ الرجوع بيمسح بيانات تاجر. امسح القيم الأول لو ده مقصود.', filled;
  end if;
  alter table public.store_products drop column if exists image_390_url;
end $do$;
