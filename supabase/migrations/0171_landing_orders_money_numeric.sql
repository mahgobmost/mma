-- 0171_landing_orders_money_numeric.sql
-- `total` و`shipping` كانوا `integer`، و`unit_price` و`discount` `numeric(12,2)`.
-- النتيجة: سعر ٦٩٩٫٧٥ + شحن ٤٥ = ٧٤٤٫٧٥ بيتخزّن ٧٤٥ — ربع جنيه بيتقرّب في كل أوردر،
-- و`unit_price × qty + shipping ≠ total` فكل تقرير بيجمع الإجمالي بيخالف مجموع البنود.
--
-- توسيع مش تضييق: int → numeric(12,2) مابيفقدش داتا.
-- قياس قبل التطبيق: sum(total) = 207508 · sum(shipping) = 2045 · ٠ صف فيه كسور (العمود int أصلًا).
--
-- لازم نشيل سياسة `landing_orders_public_insert` الأول: بتشاور على `total` في شرطها،
-- وبوستجريس بيرفض تغيير نوع عمود مستخدم في سياسة. بنرجّعها بنفس النص بالحرف بعد التغيير.
begin;

drop policy if exists landing_orders_public_insert on public.landing_orders;

alter table public.landing_orders
  alter column total type numeric(12,2) using total::numeric(12,2);

alter table public.landing_orders
  alter column shipping type numeric(12,2) using shipping::numeric(12,2);

create policy landing_orders_public_insert on public.landing_orders
  for insert to anon, authenticated
  with check ((landing_page_belongs(landing_id, workspace_id) AND ((product_id IS NULL) OR product_belongs(product_id, workspace_id)) AND (status = ANY (ARRAY['new'::text, 'pending'::text])) AND (payment_status = 'unpaid'::text) AND (COALESCE(total, 0) >= 0) AND (COALESCE(unit_price, (0)::numeric) >= (0)::numeric) AND (COALESCE(quantity, 1) > 0) AND (COALESCE(cod_collected, 0) = 0) AND (COALESCE(ship_attempts, 0) = 0) AND (confirmed_at IS NULL) AND (shipped_at IS NULL) AND (delivered_at IS NULL) AND (returned_at IS NULL) AND (cancelled_at IS NULL) AND (viewed_at IS NULL) AND (spam_at IS NULL) AND (waybill_no IS NULL) AND (courier IS NULL)));

commit;
