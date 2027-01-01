-- 0286: حدود الأوردرات — IP من الهيدرز + حد عام 300/ساعة لكل مساحة + سقف 500 سلة + سجل تجاوزات
-- السبب: order_place مسموحة لـanon مباشرة وكانت بتاخد الـIP من p_row (بيبعته المتصل)، فالحد كان بيتخطى بتغيير رقم.

begin;

create table if not exists public.order_limit_events (
  id           bigserial primary key,
  workspace_id uuid not null,
  scope        text not null,
  hit_count    integer,
  ip           text,
  phone_key    text,
  at           timestamptz not null default now()
);
alter table public.order_limit_events enable row level security;
revoke all on table public.order_limit_events from public, anon, authenticated;
grant select on table public.order_limit_events to authenticated, service_role;
drop policy if exists order_limit_events_member_read on public.order_limit_events;
create policy order_limit_events_member_read on public.order_limit_events
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

CREATE OR REPLACE FUNCTION public.order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer DEFAULT 6, p_ip_limit integer DEFAULT 10, p_window interval DEFAULT '01:00:00'::interval)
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
  v_land_rate   numeric;
  v_store_rate  numeric;
  v_fee         numeric;
  v_disc        numeric;
  v_free_over   numeric;
  v_ship        numeric;
  v_expected    numeric;
  v_price_ok    boolean := false;
begin
  -- 0210: الحدود بيبعتها اللي بينادي — فأي رقم أكبر من المسموح بيتقصّر هنا،
  -- وأي نافذة أطول من ساعة بتتقصّر لساعة. القيم الافتراضية زي ما هي.
  p_phone_limit := least(greatest(coalesce(p_phone_limit, 6), 1), 6);
  p_ip_limit    := least(greatest(coalesce(p_ip_limit, 10), 1), 10);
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
  v_ip    := nullif(btrim(split_part(coalesce(
               (nullif(current_setting('request.headers', true), '')::jsonb) ->> 'cf-connecting-ip',
               (nullif(current_setting('request.headers', true), '')::jsonb) ->> 'x-forwarded-for',
               ''
             ), ',', 1)), '');

  if v_ws is null then
    return jsonb_build_object('ok', false, 'code', 'missing_workspace');
  end if;

  -- مين اللي بينادي؟ service_role، أو إديتور على المساحة دي. غير كده = مسار الزائر.
  v_priv := (current_setting('role', true) = 'service_role')
            or (auth.uid() is not null and public.is_workspace_editor(v_ws));

  -- الزائر ممنوح له execute، والدالة security definer — يعني بتتخطى RLS.
  -- فشروط سياسة landing_orders_public_insert بتتفرض هنا بالحرف، وإلا الـanon يقدر
  -- يكتب status='delivered' أو payment_status='paid' أو total سالب.
  if not v_priv then
    if v_row.landing_id is null or not public.landing_page_belongs(v_row.landing_id, v_ws) then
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
    select body into v_body from public.landing_pages where id = v_row.landing_id;
    if v_body is null then
      raise exception 'order_place_price_mismatch: landing_page_not_found' using errcode = '42501';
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
           where sv.id = (v_line->>'variant_id')::uuid and sv.workspace_id = v_ws and sv.price = v_unit;
        elsif nullif(v_line->>'product_id', '') is not null then
          select true into v_price_ok from public.store_products sp
           where sp.id = (v_line->>'product_id')::uuid and sp.workspace_id = v_ws
             and sp.deleted_at is null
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
         where id = v_row.variant_id and workspace_id = v_ws and price = v_unit;
      elsif v_row.product_id is not null then
        select true into v_price_ok from public.store_products
         where id = v_row.product_id and workspace_id = v_ws
           and deleted_at is null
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

    -- خصم بدون كوبون حقيقي = رفض
    v_disc := coalesce(v_row.discount, 0);
    if v_disc < 0 then
      raise exception 'order_place_price_mismatch: negative_discount' using errcode = '42501';
    end if;
    if v_disc > 0 then
      if not exists (select 1 from public.coupons c
                      where c.workspace_id = v_ws
                        and upper(c.code) = upper(coalesce(v_row.coupon_code, ''))) then
        raise exception 'order_place_price_mismatch: discount_without_coupon' using errcode = '42501';
      end if;
    end if;

    -- المسارين الشرعيين
    if round(v_row.total) = round(v_goods + v_land_rate)
       or round(v_row.total) = round(v_goods + v_ship + v_fee - v_disc) then
      v_price_ok := true;
    else
      raise exception 'order_place_price_mismatch: total (expected % or %)',
        round(v_goods + v_land_rate), round(v_goods + v_ship + v_fee - v_disc) using errcode = '42501';
    end if;
    -- 0272: رسوم الدفع عند الاستلام كانت بتتحسب جوه الإجمالي وما بتتسجلش في العمود.
    -- لو الإجمالي اللي الفورم بعته جواه الرسوم (المعادلة التانية) والعمود فاضي، نسجلها.
    if v_row.fee is null and v_fee > 0
       and round(v_row.total) = round(v_goods + v_ship + v_fee - v_disc) then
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

  if v_phone is not null then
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

  -- 0244: ip and ip_country no longer exist on the table; they travel to order_ips below.
  select string_agg(format('%I', k), ', '), string_agg(format('r.%I', k), ', ')
    into v_cols, v_vals
    from jsonb_object_keys(p_row) as k
   where k not in ('ip', 'ip_country', 'email');

  if v_cols is null then
    return jsonb_build_object('ok', false, 'code', 'empty_row');
  end if;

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

revoke all on function public.order_place(jsonb, jsonb, integer, integer, interval) from public, anon;
grant execute on function public.order_place(jsonb, jsonb, integer, integer, interval) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.cart_update(p_token text, p_lines jsonb DEFAULT NULL::jsonb, p_subtotal numeric DEFAULT NULL::numeric, p_phone text DEFAULT NULL::text, p_workspace uuid DEFAULT NULL::uuid, p_store uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_workspace uuid;
  v_store uuid;
begin
  -- `p_subtotal` is kept in the signature and ignored: the browser's number is not money this shop agreed
  -- to, and the column that used to hold it is gone. Removing the parameter would change the signature and
  -- break every caller that still sends six arguments.
  if p_token is null or length(p_token) < 8 then
    raise exception 'invalid_token';
  end if;
  if p_workspace is null or p_store is null then
    raise exception 'cart_scope_required';
  end if;

  -- 0240: a store the visitor cannot see is not a store they can fill a cart on. `/s/[slug]` renders from
  -- `body.options` + `body.sections` + `body.menu`, and `html` is only the `/l/[id]` path — so «published»
  -- here is a slug plus an options object, not an html string.
  if not exists (
    select 1 from landing_pages p
     where p.id = p_store
       and p.workspace_id = p_workspace
       and p.slug is not null
       and coalesce(jsonb_typeof(p.body->'options'), 'missing') = 'object'
  ) then
    raise exception 'cart_not_found';
  end if;

  select workspace_id, store_id into v_workspace, v_store
    from store_carts
   where token = p_token
     and workspace_id = p_workspace
   limit 1;
  if found and v_store is not null and v_store is distinct from p_store then
    raise exception 'cart_not_found';
  end if;

  insert into store_carts (workspace_id, store_id, token, lines, phone, last_seen_at)
  values (
    p_workspace,
    p_store,
    p_token,
    coalesce(p_lines, '[]'::jsonb),
    p_phone,
    now()
  )
  on conflict (workspace_id, token) do update
     set lines = coalesce(p_lines, store_carts.lines),
         phone = coalesce(p_phone, store_carts.phone),
         store_id = coalesce(store_carts.store_id, excluded.store_id),
         last_seen_at = now()
   -- 0239: a cart does not need more than one write every two seconds. Inside that window the write is
   -- ignored (the row stays as it was) rather than raising: the storefront keeps working, the row stops
   -- being rewritten by a loop. The IP limit lives at the edge, not here.
   where store_carts.last_seen_at < clock_timestamp() - interval '2 seconds';

  -- 0286: سقف السلال لكل مساحة — بنحذف الأقدم فوق 500 بدل ما نرفض الزائر الجديد.
  if (select count(*) from public.store_carts where workspace_id = p_workspace) > 500 then
    delete from public.store_carts
     where workspace_id = p_workspace
       and token in (
         select token from public.store_carts
          where workspace_id = p_workspace
          order by last_seen_at asc nulls first
          offset 500
       );
  end if;
end;
$function$

;

revoke all on function public.cart_update(text, jsonb, numeric, text, uuid, uuid) from public, anon;
grant execute on function public.cart_update(text, jsonb, numeric, text, uuid, uuid) to anon, authenticated, service_role;

commit;
