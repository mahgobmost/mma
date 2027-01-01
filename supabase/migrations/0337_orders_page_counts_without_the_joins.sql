-- 0337 — orders_page: العدّ من غير الوصلات، والصفوف تتقصّ قبل الحسابات.
--
-- القياس: `/orders` على ١٠٠ ألف أوردر = **١١.٩ ثانية** (وبدون RLS ١.٦ث). السبب إن الدالة كانت بتبني
-- `base` لكل أوردرات المساحة — وفيها `left join order_phone_history` على تعبير (`phone_key`) و
-- `exists` على `blocked_phones` **لكل صف** — وبعد كده تعدّ الناتج كله وترقّم ٢٥.
--
-- الإصلاح على تلات محاور:
--   ١) العدّ (`count(*)`) بيتحسب على الفلترة بس، من غير أي وصل: الوصلات مابتغيّرش عدد الصفوف.
--   ٢) الوصلات والدرجات (risk/blocked) بتتحسب للصفحة بس (٢٥ صف)، مش لكل الأوردرات.
--   ٣) المحظورين بقوا مجموعة واحدة صغيرة (`distinct` مرة واحدة) وبيتوصّلوا بمفتاح واحد، بدل `exists`
--      لكل صف. ونفس الحكاية لتاريخ الهاتف.
--
-- تابَّي «خطر متوسط» و«خطر عالي» هما الوحيدين اللي محتاجين الدرجة لكل الصفوف، فبيمشوا على المسار
-- القديم (وصل + فلتر درجة) — وهما تابّين نادرين، مش الشاشة الافتراضية.

begin;

-- **مفيش فهارس جديدة هنا بالقصد.** `landing_orders_workspace_idx (workspace_id, created_at desc)`
-- موجود من قبل، وأي فهرس تاني على نفس العمودين نسخة مكررة بتدفع مساحة (القاعدة ٣٧٥MB من ٥٠٠) ومابتضيفش
-- قراية. اللي بيسرّع الشاشة هو شكل الاستعلام تحت، مش فهرس زايد.

CREATE OR REPLACE FUNCTION public.orders_page(p_tab text DEFAULT 'all'::text, p_search text DEFAULT ''::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0, p_sort text DEFAULT 'desc'::text, p_status text DEFAULT NULL::text, p_payment text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_archived boolean DEFAULT false, p_workspace_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE sql
 STABLE
AS $function$
  with args as (
    select
      btrim(coalesce(p_search, '')) as raw,
      coalesce(p_archived, false) as arch,
      coalesce(p_tab, 'all') as tab,
      least(greatest(coalesce(p_limit, 25), 1), 200) as lim,
      greatest(coalesce(p_offset, 0), 0) as off
  ),
  -- الفلترة بس: مفيش وصل ومفيش حساب درجة. ده اللي بيتعدّ.
  -- `not materialized`: الـCTE ده بيتقرا تلات مرات (العدّ · الصفحة · مسار الخطر)، ولما PG بيجسّده
  -- بيمسك ١٠٠ ألف صف × ٤٧ عمود مرة واحدة قبل أي حد — وده اللي كان بيخلي النسخة دي أبطأ من القديمة.
  -- من غير تجسيد، كل قراية بتاخد خطة الـindex بتاعتها (عدّ = index-only، صفحة = limit).
  light as not materialized (
    select
      o.id, o.workspace_id, o.order_no, o.name, o.phone, o.governorate, o.address, o.bundle,
      o.status, o.payment_status, o.payment_method, o.total, o.shipping, o.cod_collected,
      o.quantity, o.unit_price, o.discount, o.coupon_code, o.notes, o.notes_shared, o.spam_at,
      o.spam_by, o.waybill_no, o.waybill_at, o.courier, o.created_at, o.viewed_at,
      o.confirmed_at, o.shipped_at, o.delivered_at, o.returned_at, o.cancelled_at,
      o.ship_attempts, o.archived_at, o.landing_id, o.product_id, o.variant_id, o.channel,
      o.fee, o.source, o.campaign_source, o.campaign_name, o.session_source,
      o.session_seconds, o.sessions, o.first_seen_at
    from landing_orders o, args a
    where case when a.arch then o.archived_at is not null else o.archived_at is null end
      and (
        p_workspace_id is null
        or (o.workspace_id = p_workspace_id and public.is_workspace_member(p_workspace_id))
      )
      and (p_status is null or o.status = p_status)
      and (p_payment is null or o.payment_status = p_payment)
      and (p_from is null or o.created_at >= (p_from::timestamp at time zone 'Africa/Cairo'))
      and (p_to is null or o.created_at < ((p_to + 1)::timestamp at time zone 'Africa/Cairo'))
      and (
        a.tab in ('', 'all')
        or (a.tab like 'status:%' and o.status = split_part(a.tab, ':', 2))
        or (a.tab like 'payment:%' and o.payment_status = split_part(a.tab, ':', 2))
        -- تابّات الخطر بتتفلتر بعد حساب الدرجة، تحت.
        or a.tab like 'risk:%'
      )
      and (
        a.raw = ''
        or (
          case
            when a.raw ~ '^#?[0-9]{1,9}$'
              then o.order_no = regexp_replace(a.raw, '[^0-9]', '', 'g')::bigint
            else
              o.name ilike '%' || a.raw || '%'
              or o.phone ilike '%' || a.raw || '%'
              or o.address ilike '%' || a.raw || '%'
              or coalesce(o.bundle, '') ilike '%' || a.raw || '%'
          end
        )
      )
  ),
  -- المحظورين مرة واحدة لكل مساحة: مجموعة صغيرة بتتوصّل بمفتاح واحد بدل `exists` لكل صف.
  blocked_keys as not materialized (
    select distinct public.normalized_phone(b.phone) as k
    from blocked_phones b, args a
    where a.tab like 'risk:%'
      and b.workspace_id = p_workspace_id
  ),
  -- المسار التقيل (تابّات الخطر بس): الدرجة لكل الصفوف، لأن الفلتر عليها.
  risk_rows as not materialized (
    select l.*,
      case
        when coalesce(h.delivered, 0) + coalesce(h.returned, 0) = 0 then 'new'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.7 then 'low'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.4 then 'moderate'
        else 'high'
      end as risk
    from light l cross join args a
    left join order_phone_history h
      on h.workspace_id = l.workspace_id and public.phone_key(h.phone) = public.phone_key(l.phone)
    where a.tab like 'risk:%'
  ),
  searched as (
    -- `r.*` مش `*`: `select *` بيضم أعمدة `args` الخمسة كمان، فعدد الأعمدة بيختلف عن الفرع التاني
    -- والـUNION بيرفض. (اتقاس على قاعدة حقيقية: ٥٢ عمود مقابل ٤٧.)
    select r.* from risk_rows r cross join args a where r.risk = split_part(a.tab, ':', 2)
    union all
    select l.*, null::text as risk from light l cross join args a where a.tab not like 'risk:%'
  ),
  page as (
    select * from searched
    order by
      (case when p_sort = 'asc' then created_at end) asc nulls last,
      (case when p_sort = 'asc' then null else created_at end) desc nulls last,
      id
    limit (select lim from args) offset (select off from args)
  ),
  shaped as (
    select
      p.*,
      case
        when p.risk is not null then p.risk
        when coalesce(h.delivered, 0) + coalesce(h.returned, 0) = 0 then 'new'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.7 then 'low'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.4 then 'moderate'
        else 'high'
      end as risk_final,
      (bk.k is not null) as blocked
    from page p
    left join order_phone_history h
      on h.workspace_id = p.workspace_id and public.phone_key(h.phone) = public.phone_key(p.phone)
    left join blocked_keys bk on bk.k = public.normalized_phone(p.phone)
  )
  select json_build_object(
    -- العدّ من مصدره، مش من `searched`: `searched` اتحاد بيوسّع ٤٧ عمود لكل صف عشان `count(*)`،
    -- وده اللي خلّى النسخة دي أبطأ من القديمة على ١٠٠ ألف. العدّ محتاج عدد، مش صفوف.
    'total', (
      select case
        when a.tab like 'risk:%' then (select count(*) from risk_rows r where r.risk = split_part(a.tab, ':', 2))
        else (select count(*) from light l where true)
      end
      from args a
    ),
    'rows', (
      select coalesce(json_agg(t), '[]'::json) from (
        select id, workspace_id, order_no, name, phone, governorate, address, bundle,
          status, payment_status, payment_method, total, shipping, cod_collected,
          quantity, unit_price, discount, coupon_code, notes, notes_shared, spam_at,
          spam_by, waybill_no, waybill_at, courier, created_at, viewed_at,
          confirmed_at, shipped_at, delivered_at, returned_at, cancelled_at,
          ship_attempts, archived_at, landing_id, product_id, variant_id, channel,
          fee, source, campaign_source, campaign_name, session_source,
          session_seconds, sessions, first_seen_at,
          risk_final as risk, blocked
        from shaped
        -- الترتيب لازم يتكرر هنا: `json_agg` على نتيجة مش مرتبة بيرجّع الصفوف اللي في الـCTE بترتيب
        -- عشوائي بعد الوصلات. (اتقاس: نفس الـ١٠ صفوف بترتيب مختلف عن القديمة.)
        order by
          (case when p_sort = 'asc' then created_at end) asc nulls last,
          (case when p_sort = 'asc' then null else created_at end) desc nulls last,
          id
      ) t
    )
  );
$function$

;

revoke all on function public.orders_page(text, text, integer, integer, text, text, text, date, date, boolean, uuid) from public, anon;
grant execute on function public.orders_page(text, text, integer, integer, text, text, text, date, date, boolean, uuid) to authenticated;

commit;
