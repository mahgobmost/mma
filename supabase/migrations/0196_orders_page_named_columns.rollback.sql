-- رجوع 0196: `orders_page` ترجع لتعريف 0131 بالحرف، بما فيه `select o.*`.
--
-- الرجوع ده مش إصلاح؛ هو بس إن الشكل القديم يرجع زي ما كان لو احتاجنا نقف مكاننا.
-- اللي بيعتمد على `o.*` هيفضل يتكسر أول ما أي عمود يتسحب عن `authenticated`، فماتسيبش الدالة
-- على الحالة دي وإنت شايل امتياز عن الجدول.

-- الأوردرات المؤرشفة تخرج من القايمة.
--
-- القاعدة بترفض حذف أوردر ليه تاريخ (حركة مخزن، مرتجع، تحصيل) — وده صح. فالواجهة بقت بتأرشف بدل
-- ما تحذف. بس القايمة كانت لسه بتقرا كل الأوردرات، فالأرشفة كانت هتبان كأنها ماعملتش حاجة.
--
-- الدالة بتعاد كاملة من 0087 بشرط واحد مضاف: `o.archived_at is null`. الدالة القديمة بتتشال
-- الأول لأن الـoverload بنفس الاسم بيلخبط PostgREST في اختيار النسخة.

begin;

drop function if exists orders_page(text, text, int, int, text, text, text, date, date);

create or replace function orders_page(
  p_tab text default 'all',
  p_search text default '',
  p_limit int default 25,
  p_offset int default 0,
  p_sort text default 'desc',
  p_status text default null,
  p_payment text default null,
  p_from date default null,
  p_to date default null
) returns json language sql security invoker stable as $$
  with base as (
    select o.*,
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
    -- Archived orders are out of the working list. They are not deleted: the row keeps its history,
    -- its stock movement and its returns, and «أرشفة» is what the button offers instead of a delete
    -- the database refuses. A list that still showed them would make the button look broken.
    where o.archived_at is null
  ), filtered as (
    select * from base
    where (
        coalesce(p_tab, 'all') in ('', 'all')
        or (p_tab like 'status:%' and status = split_part(p_tab, ':', 2))
        or (p_tab like 'payment:%' and payment_status = split_part(p_tab, ':', 2))
        or (p_tab = 'risk:moderate' and risk = 'moderate')
        or (p_tab = 'risk:high' and risk = 'high')
      )
      -- The panel's filters. Each one is inert when it is null, so «no filter» is the old behaviour.
      and (p_status is null or status = p_status)
      and (p_payment is null or payment_status = p_payment)
      -- A day range is inclusive on both ends: the desk says «من ١٢ لـ٢٦», and both days belong to it.
      -- Compared as Cairo days, which is the day the desk means when it says a date.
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

-- المنحة بتتكتب صريح. `drop function` + `create` بيرجّع الدالة لحالتها الافتراضية، وأي تشديد عملته
-- ميجريشن تانية على المنح بيروح معاه — وساعتها القايمة بترجع `permission denied` للمستخدم المسجّل
-- بدل ما تقرا. المنحة جزء من الدالة، مش خطوة تانية يتنسى حد يعملها.
grant execute on function public.orders_page(text, text, int, int, text, text, text, date, date)
  to authenticated, service_role;

commit;
