-- 0171_landing_orders_money_numeric_rollback.sql
-- ⚠️ بيرجّع `total` و`shipping` لـ`integer` — وده **تضييق**: أي كسر بيتقرّب.
-- ٧٤٤٫٧٥ بيبقى ٧٤٥، والفرق بيضيع من غير أثر. عشان كده بيرفض ينفّذ إلا بعلامة صريحة.
--
-- مفيش begin/commit في الملف ده: بيتحطّ جوّه ترانزاكشن الاختبار من برّه.

do $$
begin
  if coalesce(current_setting('app.force_0171_rollback', true), '') <> 'yes' then
    raise exception '0171 rollback narrows total/shipping from numeric(12,2) to integer and ROUNDS every fraction away. Run: select set_config(''app.force_0171_rollback'', ''yes'', true);';
  end if;
end $$;

drop policy if exists landing_orders_public_insert on public.landing_orders;

alter table public.landing_orders
  alter column total type integer using round(total)::integer;

alter table public.landing_orders
  alter column shipping type integer using round(shipping)::integer;

create policy landing_orders_public_insert on public.landing_orders
  for insert to anon, authenticated
  with check ((landing_page_belongs(landing_id, workspace_id) AND ((product_id IS NULL) OR product_belongs(product_id, workspace_id)) AND (status = ANY (ARRAY['new'::text, 'pending'::text])) AND (payment_status = 'unpaid'::text) AND (COALESCE(total, 0) >= 0) AND (COALESCE(unit_price, (0)::numeric) >= (0)::numeric) AND (COALESCE(quantity, 1) > 0) AND (COALESCE(cod_collected, 0) = 0) AND (COALESCE(ship_attempts, 0) = 0) AND (confirmed_at IS NULL) AND (shipped_at IS NULL) AND (delivered_at IS NULL) AND (returned_at IS NULL) AND (cancelled_at IS NULL) AND (viewed_at IS NULL) AND (spam_at IS NULL) AND (waybill_no IS NULL) AND (courier IS NULL)));
