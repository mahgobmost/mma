-- 0386_orders_page_cursor — ترقيم /orders بمفتاح بدل OFFSET.
--
-- الرقم ٠٣٨٦ من صاحب النظام (٢ يناير ٢٠٢٧)؛ الشاشة الجديدة ما تتنشرش قبله.
--
-- **مش مقيس.** مفيش قاعدة في بيئة الشغل اللي كتبت الملف ده، فالتشغيل والقياس عند وكيل القاعدة قبل
-- الدمج. اللي مقيس هو الخوارزمية نفسها في `lib/db/cursor.test.ts` (٣٠٠٠ صف، صف بيتزوّد وسط الترقيم:
-- offset بيكرر ويضيّع، والمفتاح لأ) — لكن **الدوال دي مااتشغّلتش**.
--
-- العطل اللي الدالتين دول بيقفلوه: `orders_page(p_offset)` بتقول للقاعدة «عدّي ٩٠٠٠ صف» في كل صفحة،
-- فأي أوردر جديد بيتعمل وسط الترقيم بيزحّ الصفحة كلها — أوردر بيظهر مرتين وأوردر بيغيب، والتاجر بيبص
-- على قايمة ناقصة وهو بيفكر إنها كل أوردراته. وكمان العدّ (`count(*)`) بيتحسب في كل نداء عشان رقم
-- في آخر الشاشة.
--
-- العقد الجديد:
--   • المفتاح `(created_at, id)`: الصفحة الجاية بتبدأ من آخر أوردر اتقرا بالحرف.
--   • الرد `{ rows, has_more }` — **مفيش `total`**: الشاشة بتقول «في الأقدم» بدل رقم مش مدفوع تمنه.
--   • الدالة القديمة `orders_page` مااتلمستش: الشاشة الحالية بتشتغل زي ما هي لحد ما الباتش الجديد يوصل.
--
-- ترتيب الصفوف اتوحّد مع المفتاح: تنازلي = `created_at desc, id desc`؛ تصاعدي = `created_at asc, id asc`.
-- الدالة القديمة كانت بتقطع التعادل بـ`id asc` في الحالتين، وده مش ترتيب يقدر المفتاح يمشي عليه.

create index if not exists landing_orders_workspace_created_id_idx
  on public.landing_orders (workspace_id, created_at desc, id desc);

comment on index public.landing_orders_workspace_created_id_idx is
  'ترقيم /orders بالمفتاح: المساحة + (created_at desc, id desc) بنفس ترتيب الصفحة.';


CREATE OR REPLACE FUNCTION public.orders_page_cursor(
  p_tab text DEFAULT 'all'::text,
  p_search text DEFAULT ''::text,
  p_limit integer DEFAULT 25,
  p_sort text DEFAULT 'desc'::text,
  p_status text DEFAULT NULL::text,
  p_payment text DEFAULT NULL::text,
  p_from date DEFAULT NULL::date,
  p_to date DEFAULT NULL::date,
  p_archived boolean DEFAULT false,
  p_workspace_id uuid DEFAULT NULL::uuid,
  p_after_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_after_id uuid DEFAULT NULL::uuid
)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tab      text        := coalesce(nullif(btrim(p_tab), ''), 'all');
  v_raw      text        := btrim(coalesce(p_search, ''));
  v_arch     boolean     := coalesce(p_archived, false);
  v_lim      integer     := least(greatest(coalesce(p_limit, 25), 1), 200);
  v_after    timestamptz := p_after_created_at;
  v_after_id uuid        := p_after_id;
  v_more     boolean;
  v_rows     json;
begin
  if v_tab like 'risk:%' then
    return public.orders_page_risk_cursor(p_tab, p_search, p_limit, p_sort, p_status, p_payment,
                                          p_from, p_to, p_archived, p_workspace_id,
                                          p_after_created_at, p_after_id);
  end if;

  with filtered as (
    select o.*
    from public.landing_orders o
    where case when v_arch then o.archived_at is not null else o.archived_at is null end
      and (case
             when current_setting('role', true) = 'service_role'
               then (p_workspace_id is null or o.workspace_id = p_workspace_id)
             when p_workspace_id is null
               then exists (select 1 from public.memberships m
                            where m.workspace_id = o.workspace_id
                              and m.user_id = auth.uid()
                              and m.deleted_at is null)
             else (o.workspace_id = p_workspace_id and public.is_workspace_member(p_workspace_id))
           end)
      and (p_status is null or o.status = p_status)
      and (p_payment is null or o.payment_status = p_payment)
      and (p_from is null or o.created_at >= (p_from::timestamp at time zone 'Africa/Cairo'))
      and (p_to is null or o.created_at < ((p_to + 1)::timestamp at time zone 'Africa/Cairo'))
      and (v_tab in ('', 'all')
           or (v_tab like 'status:%' and o.status = split_part(v_tab, ':', 2))
           or (v_tab like 'payment:%' and o.payment_status = split_part(v_tab, ':', 2)))
      and (v_raw = ''
           or (case when v_raw ~ '^#?[0-9]{1,9}$'
                    then o.order_no = regexp_replace(v_raw, '[^0-9]', '', 'g')::bigint
                    else o.name ilike '%' || v_raw || '%'
                      or o.phone ilike '%' || v_raw || '%'
                      or o.address ilike '%' || v_raw || '%'
                      or coalesce(o.bundle, '') ilike '%' || v_raw || '%'
               end))
      -- المفتاح: «ابدأ بعد آخر أوردر قريته». من غير مفتاح = أول صفحة.
      and (v_after is null or v_after_id is null
           or (case when p_sort = 'asc' then (o.created_at, o.id) > (v_after, v_after_id)
                    else (o.created_at, o.id) < (v_after, v_after_id) end))
  ),
  page as (
    select * from filtered
    order by (case when p_sort = 'asc' then created_at end) asc nulls last,
             (case when p_sort = 'asc' then null else created_at end) desc nulls last,
             (case when p_sort = 'asc' then id end) asc nulls last,
             (case when p_sort = 'asc' then null else id end) desc nulls last
    -- صف زيادة: `has_more` بيتقاس مش بيتخمّن، والزيادة بتتقص قبل الرد.
    limit (v_lim + 1)
  ),
  trimmed as (
    select * from page
    order by (case when p_sort = 'asc' then created_at end) asc nulls last,
             (case when p_sort = 'asc' then null else created_at end) desc nulls last,
             (case when p_sort = 'asc' then id end) asc nulls last,
             (case when p_sort = 'asc' then null else id end) desc nulls last
    limit v_lim
  )
  select
    coalesce((
      select json_agg(t)
      from (
        select p.id, p.workspace_id, p.order_no, p.name, p.phone, p.governorate, p.address, p.bundle,
          p.status, p.payment_status, p.payment_method, p.total, p.shipping, p.cod_collected,
          p.quantity, p.unit_price, p.discount, p.coupon_code, p.notes, p.notes_shared, p.spam_at,
          p.spam_by, p.waybill_no, p.waybill_at, p.courier, p.created_at, p.viewed_at,
          p.confirmed_at, p.shipped_at, p.delivered_at, p.returned_at, p.cancelled_at,
          p.ship_attempts, p.archived_at, p.landing_id, p.product_id, p.variant_id, p.channel,
          p.fee, p.source, p.campaign_source, p.campaign_name, p.session_source,
          p.session_seconds, p.sessions, p.first_seen_at,
          case
            when coalesce(h.delivered, 0) + coalesce(h.returned, 0) = 0 then 'new'
            when h.delivered::numeric / (h.delivered + h.returned) >= 0.7 then 'low'
            when h.delivered::numeric / (h.delivered + h.returned) >= 0.4 then 'moderate'
            else 'high'
          end as risk,
          exists (select 1 from public.blocked_phones b
                   where b.workspace_id = p.workspace_id
                     and public.normalized_phone(b.phone) = public.normalized_phone(p.phone)) as blocked
        from trimmed p
        left join (
          -- سجل الموبايل محسوب على الصفحة بس (٢٥ رقم)، مش على كل أوردرات القاعدة.
          select o2.workspace_id as ws,
                 public.phone_key(o2.phone) as k,
                 count(*) filter (where o2.status = 'delivered') as delivered,
                 count(*) filter (where o2.status in ('returned', 'shipment_returned')) as returned
          from public.landing_orders o2
          where (o2.workspace_id, public.phone_key(o2.phone)) in
                (select p3.workspace_id, public.phone_key(p3.phone) from trimmed p3)
          group by 1, 2
        ) h on h.ws = p.workspace_id and h.k = public.phone_key(p.phone)
        order by (case when p_sort = 'asc' then p.created_at end) asc nulls last,
                 (case when p_sort = 'asc' then null else p.created_at end) desc nulls last,
                 (case when p_sort = 'asc' then p.id end) asc nulls last,
                 (case when p_sort = 'asc' then null else p.id end) desc nulls last
      ) t
    ), '[]'::json),
    (select count(*) from page) > v_lim
  into v_rows, v_more;

  return json_build_object('rows', v_rows, 'has_more', v_more);
end;
$function$;


CREATE OR REPLACE FUNCTION public.orders_page_risk_cursor(
  p_tab text DEFAULT 'all'::text,
  p_search text DEFAULT ''::text,
  p_limit integer DEFAULT 25,
  p_sort text DEFAULT 'desc'::text,
  p_status text DEFAULT NULL::text,
  p_payment text DEFAULT NULL::text,
  p_from date DEFAULT NULL::date,
  p_to date DEFAULT NULL::date,
  p_archived boolean DEFAULT false,
  p_workspace_id uuid DEFAULT NULL::uuid,
  p_after_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_after_id uuid DEFAULT NULL::uuid
)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with base as (
    select o.*,
      case
        when coalesce(h.delivered,0) + coalesce(h.returned,0) = 0 then 'new'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.7 then 'low'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.4 then 'moderate'
        else 'high'
      end as risk
    from public.landing_orders o
    left join public.order_phone_history h
      on h.workspace_id = o.workspace_id and public.phone_key(h.phone) = public.phone_key(o.phone)
    where case when coalesce(p_archived,false) then o.archived_at is not null else o.archived_at is null end
      and (case
             when current_setting('role', true) = 'service_role'
               then (p_workspace_id is null or o.workspace_id = p_workspace_id)
             when p_workspace_id is null
               then exists (select 1 from public.memberships m
                            where m.workspace_id = o.workspace_id
                              and m.user_id = auth.uid()
                              and m.deleted_at is null)
             else (o.workspace_id = p_workspace_id and public.is_workspace_member(p_workspace_id))
           end)
      and (p_status is null or o.status = p_status)
      and (p_payment is null or o.payment_status = p_payment)
      and (p_from is null or o.created_at >= (p_from::timestamp at time zone 'Africa/Cairo'))
      and (p_to is null or o.created_at < ((p_to + 1)::timestamp at time zone 'Africa/Cairo'))
  ), searched as (
    select * from base b
    where b.risk = split_part(coalesce(p_tab,''), ':', 2)
      and (
        btrim(coalesce(p_search,'')) = ''
        or (case
              when btrim(p_search) ~ '^#?[0-9]{1,9}$'
                then b.order_no = regexp_replace(btrim(p_search), '[^0-9]', '', 'g')::bigint
              else b.name ilike '%' || btrim(p_search) || '%'
                or b.phone ilike '%' || btrim(p_search) || '%'
                or b.address ilike '%' || btrim(p_search) || '%'
                or coalesce(b.bundle,'') ilike '%' || btrim(p_search) || '%'
            end)
      )
      and (p_after_created_at is null or p_after_id is null
           or (case when p_sort = 'asc' then (b.created_at, b.id) > (p_after_created_at, p_after_id)
                    else (b.created_at, b.id) < (p_after_created_at, p_after_id) end))
  ), page as (
    select * from searched
    order by (case when p_sort = 'asc' then created_at end) asc nulls last,
             (case when p_sort = 'asc' then null else created_at end) desc nulls last,
             (case when p_sort = 'asc' then id end) asc nulls last,
             (case when p_sort = 'asc' then null else id end) desc nulls last
    limit (least(greatest(coalesce(p_limit,25),1),200) + 1)
  ), trimmed as (
    select * from page
    order by (case when p_sort = 'asc' then created_at end) asc nulls last,
             (case when p_sort = 'asc' then null else created_at end) desc nulls last,
             (case when p_sort = 'asc' then id end) asc nulls last,
             (case when p_sort = 'asc' then null else id end) desc nulls last
    limit least(greatest(coalesce(p_limit,25),1),200)
  )
  select json_build_object(
    'rows', (
      select coalesce(json_agg(t), '[]'::json) from (
        select p.id, p.workspace_id, p.order_no, p.name, p.phone, p.governorate, p.address, p.bundle,
          p.status, p.payment_status, p.payment_method, p.total, p.shipping, p.cod_collected,
          p.quantity, p.unit_price, p.discount, p.coupon_code, p.notes, p.notes_shared, p.spam_at,
          p.spam_by, p.waybill_no, p.waybill_at, p.courier, p.created_at, p.viewed_at,
          p.confirmed_at, p.shipped_at, p.delivered_at, p.returned_at, p.cancelled_at,
          p.ship_attempts, p.archived_at, p.landing_id, p.product_id, p.variant_id, p.channel,
          p.fee, p.source, p.campaign_source, p.campaign_name, p.session_source,
          p.session_seconds, p.sessions, p.first_seen_at,
          p.risk,
          exists (select 1 from public.blocked_phones b
                   where b.workspace_id = p.workspace_id
                     and public.normalized_phone(b.phone) = public.normalized_phone(p.phone)) as blocked
        from trimmed p
        order by (case when p_sort = 'asc' then p.created_at end) asc nulls last,
                 (case when p_sort = 'asc' then null else p.created_at end) desc nulls last,
                 (case when p_sort = 'asc' then p.id end) asc nulls last,
                 (case when p_sort = 'asc' then null else p.id end) desc nulls last
      ) t
    ),
    'has_more', (select count(*) from page) > least(greatest(coalesce(p_limit,25),1),200)
  );
$function$;


revoke all on function public.orders_page_cursor(text,text,integer,text,text,text,date,date,boolean,uuid,timestamptz,uuid) from public, anon;
grant execute on function public.orders_page_cursor(text,text,integer,text,text,text,date,date,boolean,uuid,timestamptz,uuid) to authenticated;
revoke all on function public.orders_page_risk_cursor(text,text,integer,text,text,text,date,date,boolean,uuid,timestamptz,uuid) from public, anon;
grant execute on function public.orders_page_risk_cursor(text,text,integer,text,text,text,date,date,boolean,uuid,timestamptz,uuid) to authenticated;
