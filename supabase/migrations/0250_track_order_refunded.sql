-- 0250 (من 0197 عند الباني) — التتبّع يقول للعميل إن فلوسه رجعت.
-- نسخة الباني رجّعت شرط الموبايل لآخر ٩ أرقام؛ رجّعته لشرط 0239 (الموبايل الكامل المطبَّع) قبل التطبيق.
--
-- `track_order` بترجّع الحالة و`payment_status`، والاتنين مابيعرفوش حاجة عن المرتجع: الفلوس اللي رجعت
-- بتتسجّل في `store_returns` كصف لوحده. فعميل اترد له ٣٩٩ كان بيقرا «اتسلّم» وخلاص — الطلب وصل، ومفيش
-- كلمة عن فلوسه. العميل بيسأل سؤالين: الأوردر فين، والفلوس فين.
--
-- العمود الجديد `refunded` هو مجموع المرتجعات اللي حالتها `refunded` للأوردر ده. صفر يعني مفيش مرتجع،
-- و`null` مش ممكن هنا: المجموع على صفوف موجودة، واللي مفيش له صفوف بياخد 0 من `coalesce`.

begin;

drop function if exists public.track_order(text, text, text);

create or replace function public.track_order(p_slug text, p_number text, p_phone text)
returns table (
  order_no bigint,
  status text,
  payment_status text,
  total numeric,
  created_at timestamptz,
  bundle text,
  governorate text,
  -- اللي رجع للعميل من الأوردر ده. الرقم بالجنيه والقروش زي `total`.
  refunded numeric
)
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $function$
declare
  v_slug text := nullif(trim(coalesce(p_slug, '')), '');
  v_digits text := regexp_replace(coalesce(p_number, ''), '\D', '', 'g');
  v_hex text := lower(regexp_replace(coalesce(p_number, ''), '[^0-9a-zA-Z]', '', 'g'));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if v_slug is null or (v_digits = '' and v_hex = '') then
    return;
  end if;
  -- 0250: شرط 0239 متساب زي ما هو — الموبايل الكامل المطبَّع، مش آخر ٩ أرقام.
  -- نسخة الباني كانت بترجّع لـ right(...,9)، وده اللي 0239 سدّته: عميلين بيتشاركوا آخر ٩ أرقام
  -- كان واحد فيهم يقدر يقرا أوردر التاني.
  if length(public.normalized_phone(p_phone)) < 10 then
    return;
  end if;

  return query
  select o.order_no,
         o.status,
         o.payment_status,
         o.total,
         o.created_at,
         o.bundle,
         o.governorate,
         coalesce((
           select sum(r.amount)
             from public.store_returns r
            where r.order_id = o.id
              and r.status = 'refunded'
         ), 0)::numeric as refunded
    from public.landing_orders o
    join public.landing_pages p on p.id = o.landing_id
   where p.body->>'slug' = v_slug
     and o.workspace_id = p.workspace_id
     and public.normalized_phone(o.phone) = public.normalized_phone(p_phone)
     and (
       (v_digits ~ '^[0-9]{1,9}$' and o.order_no = v_digits::bigint)
       or (length(v_hex) >= 8 and replace(o.id::text, '-', '') like v_hex || '%')
     )
   order by o.created_at desc
   limit 1;
end;
$function$;

-- المنحة بتتكتب صريح بعد `drop function`: الدالة بترجّع لصلاحيتها الافتراضية.
revoke all on function public.track_order(text, text, text) from public;
grant execute on function public.track_order(text, text, text) to anon, authenticated, service_role;

commit;
