-- 0361_orders_page_tenant_guard.sql
-- عيبين اتقاسوا لايف في ٢ يناير:
--   ١) orders_page()/orders_page_risk() من غير p_workspace_id كانوا بيرجّعوا أوردرات كل المساحات
--      لأي مستخدم مسجّل (اتقاس: 102,628 أوردر من 10 مساحات لحساب مش عضو فيهم).
--      السبب: (p_workspace_id is null or (...)) — الـnull بيقصّر الشرط كله على true والدالة security definer.
--      الإصلاح: الافتراضي = مساحات عضوية المستخدم بس، وservice_role بيفضل يشوف الكل.
--   ٢) سياسة landing_orders_read كانت is_workspace_editor، فالمشاهد ماكانش يقدر يقرا الجدول
--      مع إن RPC بيرجّعله نفس بيانات المالك. بقت is_workspace_member.
--
-- اختبار دائم (شغّله بعد أي تغيير على الدالتين أو على memberships):
--   -- لازم يرجع 0 دايمًا:
--   -- set role authenticated; set request.jwt.claims = '{"sub":"<uuid>","role":"authenticated"}';
--   -- select count(*) from json_array_elements((public.orders_page(p_limit=>200)::json)->'rows') r
--   --  where (r->>'workspace_id')::uuid not in (select workspace_id from public.memberships where user_id = auth.uid() and deleted_at is null);


-- orders_page
CREATE OR REPLACE FUNCTION public.orders_page(p_tab text DEFAULT 'all'::text, p_search text DEFAULT ''::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0, p_sort text DEFAULT 'desc'::text, p_status text DEFAULT NULL::text, p_payment text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_archived boolean DEFAULT false, p_workspace_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tab   text    := coalesce(nullif(btrim(p_tab), ''), 'all');
  v_raw   text    := btrim(coalesce(p_search, ''));
  v_arch  boolean := coalesce(p_archived, false);
  v_lim   integer := least(greatest(coalesce(p_limit, 25), 1), 200);
  v_off   integer := greatest(coalesce(p_offset, 0), 0);
  v_total bigint;
  v_rows  json;
begin
  if v_tab like 'risk:%' then
    return public.orders_page_risk(p_tab, p_search, p_limit, p_offset, p_sort, p_status, p_payment,
                                     p_from, p_to, p_archived, p_workspace_id);
  end if;

  -- العدّ على مسار رفيع: نفس الفلتر، بدون أي عمود من الـ46 وبدون وصل.
  select count(*) into v_total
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
             end));

  with page as (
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
    order by (case when p_sort = 'asc' then o.created_at end) asc nulls last,
             (case when p_sort = 'asc' then null else o.created_at end) desc nulls last,
             o.id
    limit v_lim offset v_off
  )
  select coalesce(json_agg(t), '[]'::json) into v_rows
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
    from page p
    left join (
      -- سجل الموبايل محسوب على الصفحة بس (٢٥ رقم)، مش على كل أوردرات القاعدة.
      select o2.workspace_id as ws,
             public.phone_key(o2.phone) as k,
             count(*) filter (where o2.status = 'delivered') as delivered,
             count(*) filter (where o2.status in ('returned', 'shipment_returned')) as returned
      from public.landing_orders o2
      where (o2.workspace_id, public.phone_key(o2.phone)) in
            (select p3.workspace_id, public.phone_key(p3.phone) from page p3)
      group by 1, 2
    ) h on h.ws = p.workspace_id and h.k = public.phone_key(p.phone)
    order by (case when p_sort = 'asc' then p.created_at end) asc nulls last,
             (case when p_sort = 'asc' then null else p.created_at end) desc nulls last,
             p.id
  ) t;

  return json_build_object('total', v_total, 'rows', v_rows);
end;
$function$;


-- orders_page_risk
CREATE OR REPLACE FUNCTION public.orders_page_risk(p_tab text DEFAULT 'all'::text, p_search text DEFAULT ''::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0, p_sort text DEFAULT 'desc'::text, p_status text DEFAULT NULL::text, p_payment text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_archived boolean DEFAULT false, p_workspace_id uuid DEFAULT NULL::uuid)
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
  ), page as (
    select * from searched
    order by (case when p_sort = 'asc' then created_at end) asc nulls last,
             (case when p_sort = 'asc' then null else created_at end) desc nulls last,
             id
    limit least(greatest(coalesce(p_limit,25),1),200) offset greatest(coalesce(p_offset,0),0)
  )
  select json_build_object(
    'total', (select count(*) from searched),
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
        from page p
        order by (case when p_sort = 'asc' then p.created_at end) asc nulls last,
                 (case when p_sort = 'asc' then null else p.created_at end) desc nulls last,
                 p.id
      ) t
    )
  );
$function$;


-- سياسة القراءة: العضو (بما فيهم المشاهد) يقرا، الغريب لأ.
drop policy if exists landing_orders_read on public.landing_orders;
create policy landing_orders_read on public.landing_orders
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

revoke all on function public.orders_page(text,text,integer,integer,text,text,text,date,date,boolean,uuid) from public, anon;
grant execute on function public.orders_page(text,text,integer,integer,text,text,text,date,date,boolean,uuid) to authenticated;
revoke all on function public.orders_page_risk(text,text,integer,integer,text,text,text,date,date,boolean,uuid) from public, anon;
grant execute on function public.orders_page_risk(text,text,integer,integer,text,text,text,date,date,boolean,uuid) to authenticated;
