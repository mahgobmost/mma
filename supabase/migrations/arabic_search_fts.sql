-- بحث نص كامل بالعربي على المنتجات والأوردرات والعملاء.
-- (الرقم بيتحدد عند الدمج — الملف بلا رقم بقاعدة المشروع.)
--
-- اللي كان: البحث في الشاشات كان `ilike '%كلمة%'` على عمود واحد. يعني:
--   • كلمة في وصف المنتج مش بتتلاقي — البحث على الاسم بس.
--   • الترتيب أبجدي، مش بالأقرب للكلمة اللي اتكتبت.
--   • «الهدية» مش بتلاقي «هديه» ولا «هَدِيَّة»، و«الالعاب» مش بتلاقي «الألعاب».
--   • «0100» مش بتلاقي تليفون متخزن «+201000123456».
--
-- اللي بقى: tsvector بالقاموس العربي + فهرس GIN، وترتيب بـts_rank، وكل دالة بحث بتاخد
-- `p_workspace_id` وبتشترط العضوية فيه، فمفيش نتيجة من مساحة تانية.
--
-- ليه فهرس على تعبير مش عمود مولّد: عمود جديد على `landing_orders` بيعدّي في كل
-- `select *` (و`orders_page` بتبني صفوفها من الجدول)، وبيفرض إعادة كتابة الجدول كله.
-- الفهرس على دالة immutable بيدّي نفس السرعة من غير ما يغيّر شكل الجدول.

begin;

-- ١) تطبيع عربي
--
-- التشكيل والتطويل بيتشالوا **قبل** أي حاجة تانية: لو اتشالوا بالتقسيم على المسافات كانوا
-- هيقسموا الكلمة نصين («هَدِيَّة» → «ه د ي ة»). بعديهم الهمزات والألف المقصورة والتاء المربوطة
-- بتتوحّد، والأرقام العربية بتتحول لاتيني، وأي علامة ترقيم بتتحول مسافة.
--
-- الدالة immutable عن قصد: فهارس التعبير والاستعلامات لازم يشوفوا نفس النص بالحرف.
create or replace function public.arabic_norm(p_text text)
returns text
language sql
immutable
parallel safe
as $$
  select btrim(
    regexp_replace(
      lower(
        translate(
          regexp_replace(
            regexp_replace(coalesce(p_text, ''), '[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]', '', 'g'),
            '[^0-9A-Za-z\u0621-\u063A\u0641-\u064A\u0660-\u0669\u06F0-\u06F9\u0671]+', ' ', 'g'
          ),
          'أإآٱىةؤئ٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
          'اااايهوي01234567890123456789'
        )
      ),
      '\s+', ' ', 'g'
    )
  )
$$;

comment on function public.arabic_norm(text) is
  'نص عربي موحّد الشكل للبحث: بلا تشكيل ولا تطويل، همزات وألف مقصورة وتاء مربوطة موحّدة، وأرقام لاتينية.';

-- ٢) متجه البحث لكل جدول
--
-- الأوزان: الاسم A، الوصف B، والصيغة البسيطة (بلا قاموس) C. الـsimple هي اللي بتخلّي
-- البحث أثناء الكتابة يشتغل («ساع» تلاقي «ساعة») وبتخلّي التليفون ورقم الأوردر يتلاقوا بالبادئة —
-- قاموس العربية بيجذّر الكلمة، والبادئة على كلمة مجذّرة مش بادئة.
create or replace function public.product_search_vector(p_name text, p_description text)
returns tsvector
language sql
immutable
parallel safe
as $$
  select setweight(to_tsvector('arabic', public.arabic_norm(coalesce(p_name, ''))), 'A')
      || setweight(to_tsvector('arabic', public.arabic_norm(coalesce(p_description, ''))), 'B')
      || setweight(to_tsvector('simple', public.arabic_norm(coalesce(p_name, '') || ' ' || coalesce(p_description, ''))), 'C')
$$;

-- التليفون بالشكل الوطني: «+201000123456» → «01000123456». من غير كده الباحث بيكتب ٠١٠٠
-- والتليفون متخزن بكود الدولة، والبادئة مش بتطابق.
create or replace function public.phone_national(p_phone text)
returns text
language sql
immutable
parallel safe
as $$
  select case
           when d = '' then ''
           when length(d) > 10 and left(d, 2) = '20' then '0' || substr(d, 3)
           else d
         end
  from (select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as d) s
$$;

create or replace function public.order_search_vector(p_name text, p_phone text, p_order_no bigint, p_governorate text)
returns tsvector
language sql
immutable
parallel safe
as $$
  select setweight(to_tsvector('arabic', public.arabic_norm(coalesce(p_name, ''))), 'A')
      || setweight(
           to_tsvector(
             'simple',
             public.arabic_norm(coalesce(p_name, ''))
             || ' ' || public.phone_national(p_phone)
             || ' ' || regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')
             || ' ' || coalesce(p_order_no::text, '')
           ),
           'B'
         )
      -- المحافظة بوزن أقل: شاشة العملاء كانت بتفلتر بيها في المتصفح، والفهرس لازم يغطيها.
      || setweight(to_tsvector('arabic', public.arabic_norm(coalesce(p_governorate, ''))), 'C')
$$;

-- ٣) الفهارس
create index if not exists store_products_search_ar_idx
  on public.store_products using gin (public.product_search_vector(name, description));

create index if not exists landing_orders_search_ar_idx
  on public.landing_orders using gin (public.order_search_vector(name, phone, order_no, governorate));

-- ٤) بناء الاستعلام من نص المستخدم
--
-- نص واحد بيطلع استعلامين مضمومين بـOR: المجذّر بالقاموس العربي (بيلاقي «الهدية» من «هديه»)،
-- وبادئة على الصيغة البسيطة (بتلاقي «ساع» من «ساعة»، و«0100» من «01000123456»).
-- التطبيع بيشيل كل علامة ترقيم، فمفيش مدخل يقدر يبني عامل tsquery من عنده.
create or replace function public.store_search_query(p_raw text)
returns tsquery
language plpgsql
immutable
parallel safe
as $$
declare
  v_norm   text := public.arabic_norm(left(coalesce(p_raw, ''), 200));
  v_prefix text;
  v_stem   tsquery;
begin
  if v_norm = '' then
    return null;
  end if;

  select string_agg(quote_literal(term) || ':*', ' & ')
    into v_prefix
    from unnest(regexp_split_to_array(v_norm, '\s+')) as term
   where term <> '';

  if v_prefix is null then
    return null;
  end if;

  begin
    v_stem := websearch_to_tsquery('arabic', v_norm);
  exception when others then
    v_stem := null;
  end;

  return coalesce(v_stem, ''::tsquery) || to_tsquery('simple', v_prefix);
end
$$;

-- ٥) دوال البحث — كل واحدة مقيّدة بمساحة واحدة
--
-- ثلاث طبقات قفل، مش واحدة: (١) `security invoker` فالـRLS بيتطبّق على الجداول، (٢) شرط
-- `workspace_id = p_workspace_id` صريح، (٣) `is_workspace_member` بترفض مساحة مش من عضوياته
-- فبترجع صفر حتى لو حد بعت معرّف مساحة مش بتاعته.
create or replace function public.store_search_products(
  p_workspace_id uuid,
  p_query text,
  p_limit integer default 20
)
returns table (id uuid, rank real)
language sql
stable
security invoker
set search_path = public
as $$
  with q as (select public.store_search_query(p_query) as tsq)
  select p.id,
         ts_rank(public.product_search_vector(p.name, p.description), q.tsq)::real as rank
    from public.store_products p, q
   where q.tsq is not null
     and p.workspace_id = p_workspace_id
     and public.is_workspace_member(p_workspace_id)
     and p.deleted_at is null
     and public.product_search_vector(p.name, p.description) @@ q.tsq
   order by 2 desc, p.name
   limit least(greatest(coalesce(p_limit, 20), 1), 200)
$$;

create or replace function public.store_search_orders(
  p_workspace_id uuid,
  p_query text,
  p_limit integer default 20
)
returns table (id uuid, order_no bigint, archived boolean, rank real)
language sql
stable
security invoker
set search_path = public
as $$
  with q as (select public.store_search_query(p_query) as tsq)
  select o.id,
         o.order_no,
         (o.archived_at is not null) as archived,
         ts_rank(public.order_search_vector(o.name, o.phone, o.order_no, o.governorate), q.tsq)::real as rank
    from public.landing_orders o, q
   where q.tsq is not null
     and o.workspace_id = p_workspace_id
     and public.is_workspace_member(p_workspace_id)
     and public.order_search_vector(o.name, o.phone, o.order_no, o.governorate) @@ q.tsq
   order by 4 desc, o.created_at desc
   limit least(greatest(coalesce(p_limit, 20), 1), 200)
$$;

-- العملاء مالهمش جدول: العميل في النظام ده هو رقم موبايل على الأوردرات (شاشة العملاء بتجمعهم
-- من الأوردرات بنفس الطريقة). فالبحث هنا بيجمع الأوردرات المطابقة بالرقم، وبيرجّع رقم واحد
-- لكل عميل — مش نسخة تانية من قاعدة «مين العميل».
create or replace function public.store_search_customers(
  p_workspace_id uuid,
  p_query text,
  p_limit integer default 20
)
returns table (phone text, name text, orders integer, last_at timestamptz, rank real)
language sql
stable
security invoker
set search_path = public
as $$
  with q as (select public.store_search_query(p_query) as tsq)
  select o.phone,
         (array_agg(o.name order by o.created_at desc))[1] as name,
         count(*)::integer as orders,
         max(o.created_at) as last_at,
         max(ts_rank(public.order_search_vector(o.name, o.phone, o.order_no, o.governorate), q.tsq))::real as rank
    from public.landing_orders o, q
   where q.tsq is not null
     and o.workspace_id = p_workspace_id
     and public.is_workspace_member(p_workspace_id)
     and o.phone is not null
     and public.order_search_vector(o.name, o.phone, o.order_no, o.governorate) @@ q.tsq
   group by o.phone
   order by 5 desc, 4 desc
   limit least(greatest(coalesce(p_limit, 20), 1), 200)
$$;

-- ٦) الصلاحيات
--
-- anon مالوش لازمة هنا: البحث ده للتاجر وفريقه. ولو المفتاح العام نادى الدالة، الـRLS
-- والشرط بيرجّعوا صفر — بس الأفضل إنه مايوصلش أصلًا.
revoke all on function public.store_search_products(uuid, text, integer) from public;
revoke all on function public.store_search_orders(uuid, text, integer) from public;
revoke all on function public.store_search_customers(uuid, text, integer) from public;
revoke all on function public.store_search_query(text) from public;

grant execute on function public.arabic_norm(text) to authenticated, service_role;
grant execute on function public.product_search_vector(text, text) to authenticated, service_role;
grant execute on function public.order_search_vector(text, text, bigint, text) to authenticated, service_role;
grant execute on function public.phone_national(text) to authenticated, service_role;
grant execute on function public.store_search_query(text) to authenticated, service_role;
grant execute on function public.store_search_products(uuid, text, integer) to authenticated, service_role;
grant execute on function public.store_search_orders(uuid, text, integer) to authenticated, service_role;
grant execute on function public.store_search_customers(uuid, text, integer) to authenticated, service_role;

commit;
