-- 0253 — `orders_page` بتاخد المساحة كباراميتر.
-- ليه: الدالة مش بتاخد `workspace_id`، فبتقرا كل اللي المستخدم شايفه بالـRLS. حساب عضو في
-- مساحتين بيشوف أوردرات المساحتين مخلوطين. البارامتر الجديد بيقصر الرد على مساحة واحدة،
-- وبيفحص العضوية فيها قبل ما يرجّع أي صف.
-- الأساس: 0252 (من 0198 عند الباني) — نفس الـ47 عمود، نفس الفلاتر، نفس `security invoker`.
-- تعديلين على ملف الباني قبل التطبيق: المنح على التوقيع الجديد + revoke من public/anon.
--
-- ليه: الأرشفة كانت بتشيل الأوردر من القايمة وبس. `archived_at` بيتكتب، والدالة بتقصّ
-- `where o.archived_at is null`، ومفيش تاب بيرجّعه — يعني الأرشفة كانت **إخفاء** مش أرشفة، والأوردر
-- كان بيضيع من الشاشة نهائيًا. البارامتر `p_archived` بيخلي نفس الدالة تقرا الاتنين، بنفس الأعمدة
-- ونفس الفلاتر ونفس المساحة.
--
-- ده نفس جسم 0196 بالحرف (٤٧ عمود مسمّين، `security invoker`) + شرط واحد على `archived_at`.
-- الملف اللي قبله: `0196_orders_page_named_columns.sql`.

-- `orders_page` بتسمّي أعمدتها، ماتقراش `o.*`.
--
-- ليه: الدالة `security invoker`، يعني بتقرا بصلاحية اللي بيسأل. ولما اتسحب امتياز `ip` عن
-- `authenticated`، الـ`select o.*` جوه الدالة فتح العمود المسحوب معاه — فالقايمة كلها وقعت بـ403
-- وأنا مسحت عمود مش بيخصها. العمود المسحوب مش هو المشكلة؛ القراية اللي بتسأل عن كل الأعمدة هي المشكلة.
--
-- الأعمدة اللي تحت هي **كل** أعمدة الصف في `landing_orders` (٤٧ عمود) بعد ما `ip` و`ip_country`
-- اتنقلوا لجدول `order_ips` واتمسحوا من الجدول في 0244. القايمة اتأكدت على الحي عمود عمود.
--
-- الدرس اللي الملف ده اتعمل عشانه مرتين: النجمة بتجيب كل حاجة، والقايمة الناقصة بتخفي حاجة بصمت —
-- وده أسوأ. أول نسخة من الملف ده كانت ٣٢ عمود وكانت هتشيل ١٥ عمود من الرد (تأريخ الحالات، `channel`،
-- `email`، `fee`، `product_id`، `landing_id` …) من غير ما حد ياخد باله. `scripts/orders-page-columns-live.mjs`
-- بيقيس القايمة دي على الحي عمود عمود، وأي عمود جديد في الجدول لازم يتكتب هنا بالاسم.

begin;

-- التوقيعين بيتشالوا: القديم (٩ باراميتر) والجديد لو اتعمل قبل كده. البارامتر الجديد ليه default،
-- فوجود النسختين مع بعض بيعمل التباس في الاستدعاء.
drop function if exists orders_page(text, text, int, int, text, text, text, date, date);
drop function if exists orders_page(text, text, int, int, text, text, text, date, date, boolean);
drop function if exists orders_page(text, text, int, int, text, text, text, date, date, boolean, uuid);

create or replace function orders_page(
  p_tab text default 'all',
  p_search text default '',
  p_limit int default 25,
  p_offset int default 0,
  p_sort text default 'desc',
  p_status text default null,
  p_payment text default null,
  p_from date default null,
  p_to date default null,
  -- المؤرشف: `true` يعني الصفوف اللي `archived_at` بتاعها مليان، و`false` (الافتراضي) يعني اللي فاضي.
  p_archived boolean default false,
  -- المساحة: `null` يعني كل المساحات اللي المستخدم عضو فيها (السلوك القديم).
  -- مساحة محددة: لازم يكون عضو فيها، وإلا الرد فاضي.
  p_workspace_id uuid default null
) returns json language sql security invoker stable as $$
  with base as (
    select
      o.id, o.workspace_id, o.order_no, o.name, o.phone, o.governorate, o.address, o.bundle,
      o.status, o.payment_status, o.payment_method, o.total, o.shipping, o.cod_collected,
      o.quantity, o.unit_price, o.discount, o.coupon_code, o.notes, o.notes_shared, o.spam_at,
      o.spam_by, o.waybill_no, o.waybill_at, o.courier, o.created_at, o.viewed_at,
      o.confirmed_at, o.shipped_at, o.delivered_at, o.returned_at, o.cancelled_at,
      o.ship_attempts, o.archived_at, o.landing_id, o.product_id, o.variant_id, o.channel,
      o.email, o.fee, o.source, o.campaign_source, o.campaign_name, o.session_source,
      o.session_seconds, o.sessions, o.first_seen_at,
      case
        when coalesce(h.delivered, 0) + coalesce(h.returned, 0) = 0 then 'new'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.7 then 'low'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.4 then 'moderate'
        else 'high'
      end as risk,
      exists (
        select 1 from blocked_phones b
        where b.workspace_id = o.workspace_id
          and normalized_phone(b.phone) = normalized_phone(o.phone)
      ) as blocked
    from landing_orders o
    left join order_phone_history h
      on h.workspace_id = o.workspace_id and h.phone = o.phone
    where case when coalesce(p_archived, false) then o.archived_at is not null else o.archived_at is null end
      and (
        p_workspace_id is null
        or (o.workspace_id = p_workspace_id and public.is_workspace_member(p_workspace_id))
      )
  ), filtered as (
    select * from base
    where (
        coalesce(p_tab, 'all') in ('', 'all')
        or (p_tab like 'status:%' and status = split_part(p_tab, ':', 2))
        or (p_tab like 'payment:%' and payment_status = split_part(p_tab, ':', 2))
        or (p_tab = 'risk:moderate' and risk = 'moderate')
        or (p_tab = 'risk:high' and risk = 'high')
      )
      and (p_status is null or status = p_status)
      and (p_payment is null or payment_status = p_payment)
      and (p_from is null or created_at >= (p_from::timestamp at time zone 'Africa/Cairo'))
      and (p_to is null or created_at < ((p_to + 1)::timestamp at time zone 'Africa/Cairo'))
  ), typed as (
    select btrim(coalesce(p_search, '')) as raw
  ), searched as (
    select f.* from filtered f, typed t
    where t.raw = ''
      or (
        case
          when t.raw ~ '^#?[0-9]{1,9}$'
            then f.order_no = regexp_replace(t.raw, '[^0-9]', '', 'g')::bigint
          else
            f.name ilike '%' || t.raw || '%'
            or f.phone ilike '%' || t.raw || '%'
            or f.address ilike '%' || t.raw || '%'
            or coalesce(f.bundle, '') ilike '%' || t.raw || '%'
        end
      )
  )
  select json_build_object(
    'total', (select count(*) from searched),
    'rows', (select coalesce(json_agg(t), '[]'::json) from (
      select * from searched
      order by
        (case when p_sort = 'asc' then created_at end) asc nulls last,
        (case when p_sort = 'asc' then null else created_at end) desc nulls last
      limit greatest(p_limit, 1) offset greatest(p_offset, 0)
    ) t)
  );
$$;

-- 0252: المنح على التوقيع الجديد (١٠ باراميتر). التوقيع القديم (٩) اتمسح فوق، والمنح عليه بيفشل.
-- و`create or replace` بيرجّع الـACL الافتراضي اللي فيه PUBLIC — فالـrevoke قبل المنح مش اختياري:
-- الدالة الحالية مش متاحة لـanon، ولازم تفضل كده.
revoke all on function public.orders_page(text, text, int, int, text, text, text, date, date, boolean, uuid)
  from public, anon;

grant execute on function public.orders_page(text, text, int, int, text, text, text, date, date, boolean, uuid)
  to authenticated, service_role;

commit;
