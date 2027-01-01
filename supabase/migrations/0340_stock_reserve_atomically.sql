-- 0340: المخزون يتخصم ذرّيًا ويترفض الأوردر الزيادة — والمسار اليدوي للتاجر يعدّي بحركة صريحة.
--
-- العيب اللي اتقاس: ١٠ أوردرات متزامنة على مخزون ٣ → ٦ أوردرات اتعملوا (485–490)، المخزون وقف على ٠،
-- واتسجلت حركات `oversold` بـ`delta = 0`. السبب إن الخصم كان AFTER INSERT: الأوردر بيتكتب الأول،
-- وبعدين التريجر بيقرا الرصيد `for update` و**يقصّه على صفر** بدل ما يرفض.
--
-- الإصلاح:
--   ١) `order_stock_reserve` — BEFORE INSERT: `update … set stock = stock - qty where stock >= qty returning`.
--      التحديث الشرطي ذرّي: اللي بيسبق بياخد القفل والتاني بيشوف الرصيد الجديد. مفيش صف → `sold_out`
--      → الأوردر مايتكتبش أصلًا.
--   ٢) التاجر (order_place بيندا بـv_priv = true) بيعدّي: الرصيد بينزل لصفر والأوردر بيتعمل،
--      بس بتتسجل حركة `manual_oversell` بملاحظة فيها الكمية المطلوبة والنقص.
--   ٣) `order_stock_apply` (AFTER) بيسجّل الحركة بس — بدون خصم وبدون قص وبدون `oversold`.
--   ٤) `stock_take` (سطور السلة) بقى ذرّي وبيعمل نفس الحكاية.
-- الرصيد `null` = «مش متتبَّع» → يعدّي زي الأول بدون حجز وبدون حركة.
begin;

alter table public.stock_movements drop constraint if exists stock_movements_reason_check;
alter table public.stock_movements add constraint stock_movements_reason_check
  check (reason = any (array['sale','oversold','return','restock','cancelled','returned','shipment_returned','adjustment','correction','opening','manual_oversell']));

create or replace function public.order_stock_reserve()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_qty   integer := coalesce(new.quantity, 1);
  v_stock integer;
  v_left  integer;
  v_allow boolean := current_setting('app.stock_allow_negative', true) = 'on';
begin
  perform set_config('app.stock_reserved', '', true);
  perform set_config('app.stock_manual_oversell', '', true);
  perform set_config('app.stock_short', '', true);
  -- من غير ده، الـtrigger اللي بيرصد تغييرات stock بيسجّل adjustment لكل خصم → الحركة تتحسب مرتين.
  perform set_config('app.stock_ledger', 'on', true);

  if v_qty <= 0 then
    return new;
  end if;

  if new.variant_id is not null then
    select stock into v_stock from public.store_variants
     where id = new.variant_id and workspace_id = new.workspace_id;
    if not found or v_stock is null then return new; end if;

    update public.store_variants set stock = stock - v_qty
     where id = new.variant_id and workspace_id = new.workspace_id and stock >= v_qty
    returning stock into v_left;

    if v_left is null then
      if not v_allow then
        raise exception 'sold_out: variant % qty % (stock %)', new.variant_id, v_qty, v_stock using errcode = 'P0001';
      end if;
      update public.store_variants set stock = 0
       where id = new.variant_id and workspace_id = new.workspace_id;
      perform set_config('app.stock_manual_oversell', 'on', true);
      perform set_config('app.stock_short', greatest(v_qty - v_stock, 0)::text, true);
    end if;
    perform set_config('app.stock_reserved', 'on', true);
    return new;
  end if;

  if new.product_id is not null then
    select stock into v_stock from public.store_products
     where id = new.product_id and workspace_id = new.workspace_id;
    if not found or v_stock is null then return new; end if;

    update public.store_products set stock = stock - v_qty
     where id = new.product_id and workspace_id = new.workspace_id and stock >= v_qty
    returning stock into v_left;

    if v_left is null then
      if not v_allow then
        raise exception 'sold_out: product % qty % (stock %)', new.product_id, v_qty, v_stock using errcode = 'P0001';
      end if;
      update public.store_products set stock = 0
       where id = new.product_id and workspace_id = new.workspace_id;
      perform set_config('app.stock_manual_oversell', 'on', true);
      perform set_config('app.stock_short', greatest(v_qty - v_stock, 0)::text, true);
    end if;
    perform set_config('app.stock_reserved', 'on', true);
  end if;

  return new;
end;
$function$;

create or replace function public.order_stock_apply()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_qty    integer := coalesce(new.quantity, 1);
  v_manual boolean;
  v_short  integer;
  v_delta  integer;
  v_reason text;
  v_note   text;
begin
  if current_setting('app.stock_reserved', true) is distinct from 'on' then
    return new;
  end if;

  v_manual := current_setting('app.stock_manual_oversell', true) = 'on';
  v_short  := coalesce(nullif(current_setting('app.stock_short', true), '')::integer, 0);
  perform set_config('app.stock_reserved', '', true);
  perform set_config('app.stock_manual_oversell', '', true);
  perform set_config('app.stock_short', '', true);
  perform set_config('app.stock_ledger', 'on', true);

  if v_manual then
    v_reason := 'manual_oversell';
    v_delta  := -greatest(v_qty - v_short, 0);
    v_note   := 'requested ' || v_qty || ', short by ' || v_short;
  else
    v_reason := 'sale';
    v_delta  := -v_qty;
    v_note   := null;
  end if;

  if new.variant_id is not null then
    insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id, note)
    values (new.workspace_id, new.variant_id, v_delta, v_reason, new.id, v_note);
  elsif new.product_id is not null then
    insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id, note)
    values (new.workspace_id, new.product_id, v_delta, v_reason, new.id, v_note);
  end if;
  return new;
end;
$function$;

create or replace function public.stock_take(p_workspace uuid, p_product uuid, p_variant uuid, p_qty integer, p_ref uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_qty   integer := coalesce(p_qty, 1);
  v_stock integer;
  v_left  integer;
  v_allow boolean := current_setting('app.stock_allow_negative', true) = 'on';
begin
  perform set_config('app.stock_ledger', 'on', true);
  if v_qty <= 0 then return 0; end if;

  if p_variant is not null then
    select stock into v_stock from public.store_variants where id = p_variant and workspace_id = p_workspace;
    if not found or v_stock is null then return 0; end if;

    update public.store_variants set stock = stock - v_qty
     where id = p_variant and workspace_id = p_workspace and stock >= v_qty
    returning stock into v_left;

    if v_left is null then
      if not v_allow then
        raise exception 'sold_out: variant % qty % (stock %)', p_variant, v_qty, v_stock using errcode = 'P0001';
      end if;
      update public.store_variants set stock = 0 where id = p_variant and workspace_id = p_workspace;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id, note)
      values (p_workspace, p_variant, -v_stock, 'manual_oversell', p_ref,
              'requested ' || v_qty || ', short by ' || greatest(v_qty - v_stock, 0));
      return -v_stock;
    end if;

    insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
    values (p_workspace, p_variant, -v_qty, 'sale', p_ref);
    return -v_qty;
  end if;

  if p_product is not null then
    select stock into v_stock from public.store_products where id = p_product and workspace_id = p_workspace;
    if not found or v_stock is null then return 0; end if;

    update public.store_products set stock = stock - v_qty
     where id = p_product and workspace_id = p_workspace and stock >= v_qty
    returning stock into v_left;

    if v_left is null then
      if not v_allow then
        raise exception 'sold_out: product % qty % (stock %)', p_product, v_qty, v_stock using errcode = 'P0001';
      end if;
      update public.store_products set stock = 0 where id = p_product and workspace_id = p_workspace;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id, note)
      values (p_workspace, p_product, -v_stock, 'manual_oversell', p_ref,
              'requested ' || v_qty || ', short by ' || greatest(v_qty - v_stock, 0));
      return -v_stock;
    end if;

    insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
    values (p_workspace, p_product, -v_qty, 'sale', p_ref);
    return -v_qty;
  end if;

  return 0;
end;
$function$;

-- order_place: قبل الكتابة، بيعلّم إن ده مسار تاجر (v_priv) فالرصيد يسمح بالسالب المسجّل.

CREATE OR REPLACE FUNCTION public.order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer DEFAULT 6, p_ip_limit integer DEFAULT 50, p_window interval DEFAULT '01:00:00'::interval, p_ip text DEFAULT NULL::text, p_visitor boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$

declare
  v_row         public.landing_orders;
  v_ws          uuid;
  v_phone       text;
  v_ip          text;
  v_phone_count integer;
  v_ip_count    integer;
  v_ws_count    integer;
  v_id          uuid;
  v_dup         uuid;
  v_cols        text;
  v_vals        text;
  v_line        jsonb;
  v_idx         integer := 0;
  v_lines       integer := 0;
  v_priv        boolean;
  v_no          bigint;
  v_body        jsonb;
  v_listed      numeric[];
  v_unit        numeric;
  v_qty         integer;
  v_goods       numeric;
  v_goods_c     numeric;
  v_cur         text;
  v_rate_found  boolean;
  v_land_rate   numeric;
  v_store_rate  numeric;
  v_fee         numeric;
  v_disc        numeric;
  v_free_over   numeric;
  v_ship        numeric;
  v_expected    numeric;
  v_price_ok    boolean := false;
  v_c           public.coupons;
  v_max_disc    numeric;
begin
  -- 0210: الحدود بيبعتها اللي بينادي — فأي رقم أكبر من المسموح بيتقصّر هنا،
  -- وأي نافذة أطول من ساعة بتتقصّر لساعة. القيم الافتراضية زي ما هي.
  p_phone_limit := least(greatest(coalesce(p_phone_limit, 6), 1), 6);
  p_ip_limit    := least(greatest(coalesce(p_ip_limit, 50), 1), 50);
  p_window      := least(coalesce(p_window, '01:00:00'::interval), '01:00:00'::interval);
  v_row   := jsonb_populate_record(null::public.landing_orders, p_row);
  -- 0197: `status` و`payment_status` عمودين NOT NULL ولهم default في الجدول، لكن
  -- jsonb_populate_record بيرجّع null لما الراوت مايبعتهومش، والتحقق تحت بيرفض الطلب.
  -- مسارات المتجر (`store/order`, `store/cart-order`) مابتبعتهمش — فكل أوردر متجر كان بيفشل.
  -- القيمة هنا هي نفس default العمود بالحرف، فمفيش سلوك جديد بيتفتح.
  v_row.status         := coalesce(v_row.status, 'new');
  v_row.payment_status := coalesce(v_row.payment_status, 'unpaid');

  v_ws    := v_row.workspace_id;
  v_phone := nullif(btrim(coalesce(v_row.phone, '')), '');
  -- 0286: الـIP بيتقرا من هيدرز الريكوست اللي PostgREST بيحطها، مش من جسم الطلب.
  -- الدالة مسموحة لـanon مباشرة، فأي حد كان بيبعت p_row.ip ويغيّره كل مرة وبيتخطى الحد.
  -- لو مفيش هيدر (نداء داخلي) v_ip بيفضل null وحد الـIP بيتخطى — الحد العام للمساحة هو اللي بيحمي.
  -- 0321: الـIP بييجي من الراوت صريح في p_ip. الهيدرز احتياطي بس — لأن الدالة بتتنادى
  -- من السيرفر، فـrequest.headers بتوصل IP الحافة (Cloudflare) مش IP العميل، وده كان بيخلي
  -- حد «10 أوردرات/ساعة لكل IP» عمليًا حد لكل المساحة. لو مفيش p_ip ولا هيدر، v_ip بيفضل null.
  v_ip    := nullif(btrim(coalesce(p_ip, '')), '');
  if v_ip is null then
    v_ip  := nullif(btrim(split_part(coalesce(
               (nullif(current_setting('request.headers', true), '')::jsonb) ->> 'cf-connecting-ip',
               (nullif(current_setting('request.headers', true), '')::jsonb) ->> 'x-forwarded-for',
               ''
             ), ',', 1)), '');
  end if;

  if v_ws is null then
    return jsonb_build_object('ok', false, 'code', 'missing_workspace');
  end if;

  -- مين اللي بينادي؟ service_role، أو إديتور على المساحة دي. غير كده = مسار الزائر.
  -- 0321: `p_visitor` بيخلي الراوت ينادي بـservice_role (عشان الـIP يبقى موثوق ومحدش يزوّره)
  -- من غير ما يفتح مسار الزائر. لو الراوت بعت p_visitor => true، الحمايات الـ15 بتفضل شغالة:
  -- إعادة حساب السعر من الكتالوج · ملكية المنتج · حد الموبايل · تصفير archived_at/order_no ·
  -- تثبيت shipping/fee · ربط العملة.
  -- الـdefault false مقصود: أي نداء تاجر قديم يفضل بسلوكه الحالي.
  v_priv := ((current_setting('role', true) = 'service_role')
             or (auth.uid() is not null and public.is_workspace_editor(v_ws)))
            and not coalesce(p_visitor, false);

  -- 0302: الحظر لازم يمنع الأوردر نفسه، مش يعلّم في الشاشة بس. مسار الزائر بس — مسار التاجر
  -- المميّز (service_role) مابيتقفلش، لأنه هو اللي بيسجّل وبيصحّح.
  -- الرد هنا `ok:false` مش exception: الـexception بيلغي الـtransaction كلها، فصف المحاولة
  -- اللي بنكتبه فوق كان هيتمسح معاها.
  if not v_priv and v_phone is not null and exists (
       select 1 from public.blocked_phones b
        where b.workspace_id = v_ws
          and public.phone_key(b.phone) = public.phone_key(v_phone)
     ) then
    insert into public.order_limit_events (workspace_id, scope, hit_count, ip, phone_key)
    values (v_ws, 'blocked_phone', 1, v_ip, public.phone_key(v_phone));
    return jsonb_build_object('ok', false, 'code', 'phone_blocked', 'phone', v_phone);
  end if;

  -- الزائر ممنوح له execute، والدالة security definer — يعني بتتخطى RLS.
  -- فشروط سياسة landing_orders_public_insert بتتفرض هنا بالحرف، وإلا الـanon يقدر
  -- يكتب status='delivered' أو payment_status='paid' أو total سالب.
  if not v_priv then
    -- 0300: أوردر المتجر مالوش landing_id. الشرط القديم كان بيرفضه قبل أي تحقق سعر، فمسار
    -- المتجر كان مضطر يعدّي بمفتاح service_role — وده كان بيلغي الـ15 حماية اللي تحت كلها.
    -- الجديد: landing_id لو موجود لازم يخص المساحة؛ ولو مفيش، لازم يكون فيه منتج/خيار أو سطور.
    if v_row.landing_id is not null then
      if not public.landing_page_belongs(v_row.landing_id, v_ws) then
        raise exception 'order_place_forbidden: landing_id' using errcode = '42501';
      end if;
    elsif v_row.product_id is null and v_row.variant_id is null
          and (p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0) then
      raise exception 'order_place_forbidden: landing_id' using errcode = '42501';
    end if;
    if v_row.product_id is not null and not public.product_belongs(v_row.product_id, v_ws) then
      raise exception 'order_place_forbidden: product_id' using errcode = '42501';
    end if;
    if v_row.status not in ('new', 'pending') then
      raise exception 'order_place_forbidden: status' using errcode = '42501';
    end if;
    if v_row.payment_status <> 'unpaid' then
      raise exception 'order_place_forbidden: payment_status' using errcode = '42501';
    end if;
    -- صفر أو سالب مرفوض
    if v_row.total is null or v_row.total <= 0 then
      raise exception 'order_place_forbidden: nonpositive_total' using errcode = '42501';
    end if;

    v_qty := coalesce(v_row.quantity, 1);
    if v_qty < 1 or v_qty > 99 then
      raise exception 'order_place_forbidden: quantity' using errcode = '42501';
    end if;

    -- أسعار الصفحة (لاندنج) وأسعار المنتج/الخيار (متجر)
    -- 0300: مسار المتجر مالوش صفحة. v_body بيفضل null وكل استخداماته تحت null-safe
    -- (coalesce/nullif)، والشحن والرسوم بييجوا من store_shipping_rules/store_rules.
    if v_row.landing_id is not null then
      select body into v_body from public.landing_pages where id = v_row.landing_id;
      if v_body is null then
        raise exception 'order_place_price_mismatch: landing_page_not_found' using errcode = '42501';
      end if;
    end if;

    select coalesce(array_agg(p) filter (where p > 0), '{}')
      into v_listed
      from (
        select nullif(v_body->'facts'->>'price', '')::numeric as p
        union all
        select nullif(b->>'price', '')::numeric
          from jsonb_array_elements(coalesce(v_body->'facts'->'bundles', '[]'::jsonb)) as b
      ) s;

    v_unit := v_row.unit_price;

    -- 0200: مسار السلة (`cart-order`) مابيبعتش `product_id` ولا `variant_id` على مستوى الأوردر،
    -- فالسعر مايتحققش من الأوردر خالص — وسلة بسطر واحد كانت بتفشل بـunit_price_not_listed.
    -- لو الأوردر مالوش منتج/خيار وفيه سطور، السعر بيتحقق من السطور (نفس منطق 0199).
    if v_unit is null or v_unit <= 0
       or (v_row.product_id is null and v_row.variant_id is null
           and p_lines is not null and jsonb_typeof(p_lines) = 'array'
           and jsonb_array_length(p_lines) > 0) then
      -- 0199: سلة بأكتر من سطر — `cart-order` بيبعت `unit_price = null` عن قصد (مفيش سعر واحد
      -- للأوردر كله). البضاعة بتتحسب من السطور، وكل سطر بيتحقق سعره لوحده.
      if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
        raise exception 'order_place_price_mismatch: unit_price' using errcode = '42501';
      end if;

      v_goods := 0;
      for v_line in select * from jsonb_array_elements(p_lines) loop
        v_unit := nullif(v_line->>'unit_price', '')::numeric;
        v_qty  := coalesce(nullif(v_line->>'qty', '')::int, 0);
        if v_unit is null or v_unit <= 0 then
          raise exception 'order_place_price_mismatch: lines.unit_price' using errcode = '42501';
        end if;

        v_price_ok := false;
        if v_unit = any(v_listed) then
          v_price_ok := true;
        elsif nullif(v_line->>'variant_id', '') is not null then
          select true into v_price_ok from public.store_variants sv
           where sv.id = (v_line->>'variant_id')::uuid and sv.workspace_id = v_ws and sv.price = v_unit
             and coalesce(sv.active, true);
        elsif nullif(v_line->>'product_id', '') is not null then
          select true into v_price_ok from public.store_products sp
           where sp.id = (v_line->>'product_id')::uuid and sp.workspace_id = v_ws
             and sp.deleted_at is null and sp.active
             and coalesce(least(coalesce(sp.displayed_price, sp.sale_price), sp.price),
                          coalesce(sp.displayed_price, sp.sale_price), sp.price) = v_unit;
        end if;
        if v_price_ok is not true then
          raise exception 'order_place_price_mismatch: lines.unit_price_not_listed' using errcode = '42501';
        end if;

        v_goods := v_goods + v_unit * v_qty;
      end loop;
      v_qty := coalesce(v_row.quantity, 1);
    else
      -- 0199: السعر اللي المتجر بيبيعه فعلًا هو `shownPrice` (displayed → sale → list، والأقل
      -- من الاتنين). المقارنة القديمة كانت `coalesce(sale_price, price)`، فمنتج `sale_price`
      -- بتاعه أعلى من `price` (زي 649/699) كان بيترفض — وهو نفس الرقم اللي الصفحة بتعرضه.
      v_price_ok := false;
      if v_unit = any(v_listed) then
        v_price_ok := true;
      elsif v_row.variant_id is not null then
        select true into v_price_ok from public.store_variants
         where id = v_row.variant_id and workspace_id = v_ws and price = v_unit
           and coalesce(active, true);
      elsif v_row.product_id is not null then
        select true into v_price_ok from public.store_products
         where id = v_row.product_id and workspace_id = v_ws
           and deleted_at is null and active
           and coalesce(least(coalesce(displayed_price, sale_price), price),
                        coalesce(displayed_price, sale_price), price) = v_unit;
      end if;
      if v_price_ok is not true then
        raise exception 'order_place_price_mismatch: unit_price_not_listed' using errcode = '42501';
      end if;

      v_goods := v_unit * v_qty;
    end if;

    -- شحن نسخة الصفحة (مسار اللاندنج)
    v_land_rate := greatest(coalesce(nullif(v_body->'options'->'shipping'->>v_row.governorate, '')::numeric, 0), 0);

    -- شحن جدول الشحن (مسار المتجر): صفر بيتشال إلا لو is_free، زي rateMap
    select r.price into v_store_rate
      from public.shipping_rates r
     where r.workspace_id = v_ws and r.governorate = v_row.governorate
       and (r.price > 0 or r.is_free is true)
     limit 1;
    v_rate_found := v_store_rate is not null;
    v_store_rate := coalesce(v_store_rate, v_land_rate);

    -- 0205: قواعد التوصيل بقت في `store_shipping_rules` (الكود اللايف بيقرا ويكتب فيها)،
    -- وبعدها `store_rules` (الخطوة القديمة، مسيبينها في السلسلة)، وبعدهم جسم الصفحة.
    -- نفس ترتيب `lib/orders/shipping.ts` بالحرف، وإلا المتجر بيحسب رسوم والأوردر يرفضها.
    select r.cod_fee, r.free_over into v_fee, v_free_over
      from public.store_shipping_rules r where r.workspace_id = v_ws;
    if v_fee is null and v_free_over is null then
      select s.cod_fee, s.free_over into v_fee, v_free_over
        from public.store_rules s where s.workspace_id = v_ws;
    end if;
    if v_fee is null then
      v_fee := greatest(coalesce(nullif(v_body->'options'->'shippingRules'->>'codFee', '')::numeric, 0), 0);
    end if;
    if v_free_over is null then
      v_free_over := nullif(v_body->'options'->'shippingRules'->>'freeOver', '')::numeric;
    end if;
    v_fee := coalesce(v_fee, 0);

    v_ship := case when v_free_over is not null and v_goods >= v_free_over then 0 else v_store_rate end;

    -- 0314: شحن مجاني لأن السعر مش موجود = فلوس بتتوه. مسار المتجر لازم سعر للمحافظة،
    -- إلا لو الشحن مجاني بقاعدة `free_over` ووصل الأوردر للحد.
    if v_row.channel = 'store' and not coalesce(v_rate_found, false)
       and not (v_free_over is not null and v_goods >= v_free_over) then
      raise exception 'shipping_rate_missing: مفيش سعر شحن لمحافظة %', v_row.governorate using errcode = '22023';
    end if;

    -- خصم بدون كوبون حقيقي = رفض
    v_disc := coalesce(v_row.discount, 0);
    if v_disc < 0 then
      raise exception 'order_place_price_mismatch: negative_discount' using errcode = '42501';
    end if;
    -- 0312: تحقق كامل من الكوبون — موجود · متاح · مابدأش · انتهى · حد أدنى · حد استخدامات
    if nullif(btrim(coalesce(v_row.coupon_code, '')), '') is null then
      if v_disc > 0 then
        raise exception 'order_place_price_mismatch: discount_without_coupon' using errcode = '42501';
      end if;
    else
      v_c := public.coupon_validate(v_ws, v_row.coupon_code, v_goods);
      -- 0332: الخصم بيتحسب من صف الكوبون. الرقم اللي المتصل بيبعته مش حقيقة.
      v_max_disc := case v_c.kind
                      when 'percent'       then round(v_goods * v_c.value / 100.0, 2)
                      when 'fixed'         then least(v_c.value, v_goods)
                      when 'free_shipping' then coalesce(v_ship, 0)
                      else 0
                    end;
      v_max_disc := greatest(coalesce(v_max_disc, 0), 0);
      if v_disc > v_max_disc + 0.01 then
        raise exception 'discount_exceeds_coupon: الكوبون % قيمته % والمطلوب خصمه %',
          v_c.code, v_max_disc, v_disc using errcode = '42501';
      end if;
    end if;

    -- المسارين الشرعيين
    -- 0313: مقارنة بالظبط زي القيد — مفيش round() هنا، عشان الدالة والقاعدة يقيسوا بمسطرة واحدة
    -- 0332: المسارين الشرعيين — والخصم بيتخصم في الاتنين. مفيش مسار بيعدّي بخصم غير محسوب.
    if v_row.total = v_goods + v_land_rate - v_disc
       or v_row.total = v_goods + v_ship + v_fee - v_disc then
      v_price_ok := true;
    else
      raise exception 'order_place_price_mismatch: total (expected % or %)',
        v_goods + v_land_rate - v_disc, v_goods + v_ship + v_fee - v_disc using errcode = '42501';
    end if;
    -- 0272: رسوم الدفع عند الاستلام كانت بتتحسب جوه الإجمالي وما بتتسجلش في العمود.
    -- لو الإجمالي اللي الفورم بعته جواه الرسوم (المعادلة التانية) والعمود فاضي، نسجلها.
    if v_row.fee is null and v_fee > 0
       and v_row.total = v_goods + v_ship + v_fee - v_disc then
      p_row := p_row || jsonb_build_object('fee', v_fee);
      v_row.fee := v_fee;
    end if;
    if coalesce(v_row.quantity, 1) <= 0 then
      raise exception 'order_place_forbidden: quantity' using errcode = '42501';
    end if;
    if coalesce(v_row.cod_collected, 0) <> 0 or coalesce(v_row.ship_attempts, 0) <> 0 then
      raise exception 'order_place_forbidden: counters' using errcode = '42501';
    end if;
    if v_row.confirmed_at is not null or v_row.shipped_at is not null or v_row.delivered_at is not null
       or v_row.returned_at is not null or v_row.cancelled_at is not null or v_row.viewed_at is not null
       or v_row.spam_at is not null or v_row.waybill_no is not null or v_row.courier is not null then
      raise exception 'order_place_forbidden: admin_columns' using errcode = '42501';
    end if;
  end if;

  -- 0312: كود الكوبون بيتحقق في كل المسارات — حتى service_role.
  if v_priv and nullif(btrim(coalesce(v_row.coupon_code, '')), '') is not null then
    select coalesce(sum(coalesce((l->>'unit_price')::numeric, 0) * coalesce((l->>'qty')::int, 0)), 0)
      into v_goods_c
      from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) l;
    if v_goods_c = 0 then
      v_goods_c := coalesce(v_row.unit_price, 0) * coalesce(v_row.quantity, 1);
    end if;
    v_c := public.coupon_validate(v_ws, v_row.coupon_code, v_goods_c);
    -- 0332: نفس سقف الكوبون على مسار التاجر
    v_max_disc := case v_c.kind
                    when 'percent'       then round(v_goods_c * v_c.value / 100.0, 2)
                    when 'fixed'         then least(v_c.value, v_goods_c)
                    when 'free_shipping' then coalesce(v_row.shipping, 0)
                    else 0
                  end;
    v_max_disc := greatest(coalesce(v_max_disc, 0), 0);
    if coalesce(v_row.discount, 0) > v_max_disc + 0.01 then
      raise exception 'discount_exceeds_coupon: الكوبون % قيمته % والمطلوب خصمه %',
        v_c.code, v_max_disc, coalesce(v_row.discount, 0) using errcode = '42501';
    end if;
  end if;

  if v_row.name           is null then raise exception 'order_place_missing: name'           using errcode = '22004'; end if;
  if v_row.phone          is null then raise exception 'order_place_missing: phone'          using errcode = '22004'; end if;
  if v_row.governorate    is null then raise exception 'order_place_missing: governorate'    using errcode = '22004'; end if;
  if v_row.address        is null then raise exception 'order_place_missing: address'        using errcode = '22004'; end if;
  if v_row.status         is null then raise exception 'order_place_missing: status'         using errcode = '22004'; end if;
  if v_row.payment_status is null then raise exception 'order_place_missing: payment_status' using errcode = '22004'; end if;

  -- التحقق من السطور قبل أي كتابة
  if p_lines is not null and jsonb_typeof(p_lines) = 'array' then
    for v_line in select * from jsonb_array_elements(p_lines) loop
      v_idx := v_idx + 1;
      -- 0198: مسار اللاندنج مابيبعتش product_id ولا variant_id (الصفحة مش بتشاور على منتج،
      -- فالسطر بيوصف اللي اتباع بالاسم بس). الطلب كان بيرفضه، فكل أوردر لاندنج كان بيفشل.
      -- الشرط بيتفرض لما الأوردر نفسه بيشاور على منتج/خيار (= مسار المتجر) — ساعتها السطر لازم يطابقه.
      if (v_row.product_id is not null or v_row.variant_id is not null)
         and coalesce(nullif(v_line->>'product_id', ''), nullif(v_line->>'variant_id', '')) is null then
        raise exception 'order_place_missing: lines[%].product_id', v_idx - 1 using errcode = '22004';
      end if;
      if coalesce(nullif(v_line->>'qty', '')::int, 0) <= 0 then
        raise exception 'order_place_missing: lines[%].qty', v_idx - 1 using errcode = '22004';
      end if;
      if not v_priv and coalesce(nullif(v_line->>'unit_price', '')::numeric, 0) <= 0 then
        raise exception 'order_place_forbidden: lines[%].unit_price', v_idx - 1 using errcode = '42501';
      end if;
    end loop;
    v_idx := 0;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_ws::text || ':'     || coalesce(v_phone, ''), 0));
  perform pg_advisory_xact_lock(hashtextextended(v_ws::text || ':ip:' || coalesce(v_ip, '<none>'), 0));

  if v_phone is not null and p_row ? 'total' then
    select o.id into v_dup
      from public.landing_orders o
     where o.workspace_id = v_ws
       and public.phone_key(o.phone) = public.phone_key(v_phone)
       and o.status <> 'cancelled'
       and o.created_at >= now() - interval '2 minutes'
       and coalesce(o.product_id::text, '') = coalesce(nullif(p_row->>'product_id', ''), '')
       and coalesce(o.bundle, '') = coalesce(p_row->>'bundle', '')
       and o.total::numeric is not distinct from nullif(p_row->>'total', '')::numeric
     order by o.created_at desc
     limit 1;
    if v_dup is not null then
      select o.order_no into v_no from public.landing_orders o where o.id = v_dup;
      return jsonb_build_object('ok', true, 'id', v_dup, 'order_no', v_no, 'duplicate', true, 'lines', 0);
    end if;
  end if;

  -- 0286: الحد العام للمساحة (٣٠٠/ساعة) — شبكة أمان مستقلة عن أي حقل بيبعته المتصل.
  select count(*) into v_ws_count
    from public.landing_orders o
   where o.workspace_id = v_ws
     and o.created_at >= now() - interval '1 hour'
     and o.status <> 'cancelled';
  if v_ws_count >= 300 then
    insert into public.order_limit_events (workspace_id, scope, hit_count, ip, phone_key)
    values (v_ws, 'workspace', v_ws_count, v_ip, public.phone_key(v_phone));
    return jsonb_build_object('ok', false, 'code', 'too_many_orders', 'scope', 'workspace', 'count', v_ws_count);
  end if;

  -- 0326: التاجر المسجّل (v_priv) مش عميل بيتحقق منه — هو صاحب المتجر. قفله عن نفسه
  -- أسوأ من أي إغراق، لأن الغلط بيحصل في اللحظة اللي هو محتاج يصلّح فيها.
  -- الزائر لسه محكوم بـ6، وحد الـIP (50) وحد المساحة (300) على الجميع.
  if v_phone is not null and not v_priv then
    select count(*) into v_phone_count
      from public.landing_orders
     where workspace_id = v_ws and public.phone_key(phone) = public.phone_key(v_phone)
       and created_at >= now() - p_window and status <> 'cancelled';
    if v_phone_count >= p_phone_limit then
      insert into public.order_limit_events (workspace_id, scope, hit_count, ip, phone_key)
      values (v_ws, 'phone', v_phone_count, v_ip, public.phone_key(v_phone));
      return jsonb_build_object('ok', false, 'code', 'too_many_orders', 'scope', 'phone', 'count', v_phone_count);
    end if;
  end if;

  -- 0286: حد الـIP بيتحسب على IP حقيقي من الهيدر بس. لو مفيش IP معروف بيتخطى (الحد العام فوق هو اللي بيحمي).
  if v_ip is not null then
    select count(*) into v_ip_count
      from public.landing_orders o
      join public.order_ips oi on oi.order_id = o.id
     where o.workspace_id = v_ws
       and o.created_at >= now() - p_window and o.status <> 'cancelled'
       and oi.ip = v_ip;
    if v_ip_count >= p_ip_limit then
      insert into public.order_limit_events (workspace_id, scope, hit_count, ip, phone_key)
      values (v_ws, 'ip', v_ip_count, v_ip, public.phone_key(v_phone));
      return jsonb_build_object('ok', false, 'code', 'too_many_orders', 'scope', 'ip', 'count', v_ip_count);
    end if;
  end if;

  -- 0287: حقول مابيقررهاش المتصل. مسار الزائر بس — مسار التاجر المميّز مايتغيّرش.
  -- archived_at: عميل كان بيقدر يخفي أوردره من /orders نهائيًا (orders_page بتفلتر archived_at is null).
  -- order_no: الـtrigger بيحط الرقم بس لو null، فكان المتصل بيختار رقم أوردره.
  -- shipping/fee: كانوا بيتخزنوا زي ما اتبعتوا، والإجمالي بس هو اللي بيتحقق.
  if not v_priv then
    p_row := p_row - 'archived_at' - 'order_no';
    if v_ship is not null then
      p_row := p_row || jsonb_build_object('shipping', v_ship);
    end if;
    if v_fee is not null then
      p_row := p_row || jsonb_build_object('fee', v_fee);
    end if;
  end if;

  -- 0244: ip and ip_country no longer exist on the table; they travel to order_ips below.
  -- 0313: عملة الأوردر لازم تطابق عملة المنتجات اللي جواه
  if v_row.currency is not null then
    p_row := p_row || jsonb_build_object('currency', upper(btrim(v_row.currency)));
    v_row.currency := upper(btrim(v_row.currency));
  end if;
  v_cur := coalesce(nullif(btrim(v_row.currency), ''), 'EGP');

  if v_row.product_id is not null then
    select upper(p.currency) into v_cur from public.store_products p where p.id = v_row.product_id;
    if v_cur is not null and v_cur <> coalesce(nullif(btrim(v_row.currency), ''), 'EGP') then
      raise exception 'order_currency_mismatch: عملة المنتج % مش عملة الأوردر %',
        v_cur, coalesce(nullif(btrim(v_row.currency), ''), 'EGP') using errcode = '22023';
    end if;
  end if;

  if p_lines is not null and jsonb_typeof(p_lines) = 'array' then
    select string_agg(distinct upper(p.currency), ',') into v_cur
      from jsonb_array_elements(p_lines) l
      join public.store_products p on p.id = nullif(l->>'product_id', '')::uuid
     where p.currency is not null;
    if v_cur is not null and v_cur <> coalesce(nullif(btrim(v_row.currency), ''), 'EGP') then
      raise exception 'order_currency_mismatch: عملة السطور % مش عملة الأوردر %',
        v_cur, coalesce(nullif(btrim(v_row.currency), ''), 'EGP') using errcode = '22023';
    end if;
  end if;

  select string_agg(format('%I', k), ', '), string_agg(format('r.%I', k), ', ')
    into v_cols, v_vals
    from jsonb_object_keys(p_row) as k
   where k not in ('ip', 'ip_country', 'email');

  if v_cols is null then
    return jsonb_build_object('ok', false, 'code', 'empty_row');
  end if;

  -- 0340: المسار اليدوي للتاجر يسمح بأوردر على رصيد غير كافي (وبيتسجل manual_oversell). الزائر لأ.
  perform set_config('app.stock_allow_negative', case when v_priv then 'on' else '' end, true);

  execute format(
    'insert into public.landing_orders (%s) select %s from jsonb_populate_record(null::public.landing_orders, $1) r returning id',
    v_cols, v_vals
  ) into v_id using p_row;

  -- 0244: the address lives in its own table, editor-only, and never on the order row the browser reads.
  insert into public.order_ips (order_id, workspace_id, ip, ip_country)
  values (v_id, v_ws, v_ip, nullif(btrim(coalesce(p_row->>'ip_country', '')), ''))
  on conflict (order_id) do update
     set ip = excluded.ip, ip_country = excluded.ip_country;

  -- 0260: الإيميل ليه بيته الخاص (editor+) — وبنكتبه كمان على العمود القديم لحد 0261 (dual write).
  insert into public.order_contacts (order_id, workspace_id, email)
  values (v_id, v_ws, nullif(btrim(coalesce(p_row->>'email', '')), ''))
  on conflict (order_id) do update
     set email = excluded.email;

  -- 0311: استهلاك الكوبون بيتكتب من أول لحظة مع الأوردر — الـorder_id مش بيتحدّث بعدين.
  -- الشرط not exists بيمنع التكرار لو الكود كتب الصف بنفسه كمان.
  if coalesce(v_row.discount, 0) > 0
     and nullif(btrim(coalesce(v_row.coupon_code, '')), '') is not null then
    insert into public.coupon_redemptions (coupon_id, workspace_id, order_id, phone, amount)
    select c.id, v_ws, v_id, v_row.phone, coalesce(v_row.discount, 0)
      from public.coupons c
     where c.workspace_id = v_ws
       and upper(c.code) = upper(btrim(v_row.coupon_code))
       and not exists (
         select 1 from public.coupon_redemptions r
          where r.order_id = v_id and r.coupon_id = c.id
       )
     limit 1;
  end if;

  -- السطور: بتتسجل. المخزون ما بيتلمسش لأوردرات اللاندنج بس (0187 + 0195).
  -- المفتاح بيتضبط فقط لما الأوردر نفسه مالوش product_id (= مسار لاندنج).
  -- أوردر المتجر (product_id مش null) → المفتاح مايتضبطش → المخزون يخصم زي ما كان.
  if p_lines is not null and jsonb_typeof(p_lines) = 'array' and jsonb_array_length(p_lines) > 0 then
    -- 0201: 0195 كانت بتضبط المفتاح لما الأوردر مالوش product_id — وده بيشمل أوردرات السلة
    -- (اللي بتشاور على المنتج في السطور بس)، فالمخزون ماكانش بيتخصم لأي سلة، ولا حتى للخيارات.
    -- الشرط الصح: أوردر لاندنج حقيقي = مفيش منتج ولا خيار في الأوردر ولا في أي سطر.
    if v_row.product_id is null and v_row.variant_id is null
       and not exists (
         select 1 from jsonb_array_elements(p_lines) l
          where coalesce(nullif(l->>'product_id', ''), nullif(l->>'variant_id', '')) is not null
       ) then
      perform set_config('app.skip_item_stock', 'on', true);
    end if;
    for v_line in select * from jsonb_array_elements(p_lines) loop
      insert into public.landing_order_items (order_id, workspace_id, product_id, variant_id, name, qty, unit_price)
      values (
        v_id,
        v_ws,
        nullif(v_line->>'product_id', '')::uuid,
        nullif(v_line->>'variant_id', '')::uuid,
        nullif(v_line->>'name', ''),
        (v_line->>'qty')::int,
        nullif(v_line->>'unit_price', '')::numeric
      );
      v_lines := v_lines + 1;
    end loop;
    perform set_config('app.skip_item_stock', '', true);
  end if;

  select o.order_no into v_no from public.landing_orders o where o.id = v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'order_no', v_no, 'lines', v_lines);
end;
$function$
;


drop trigger if exists order_stock_reserve_trg on public.landing_orders;
create trigger order_stock_reserve_trg
  before insert on public.landing_orders
  for each row execute function public.order_stock_reserve();

commit;
