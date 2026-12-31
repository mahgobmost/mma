-- 0184_store_settings_atomic.sql
-- B4-1: إعدادات المتجر (البيكسل والعملة) بتتحفظ بقراءة في المتصفح وكتابة للجسم كله.
--   الشاشة بتقرا body، بتدمج الـoptions، وبعدين بتكتب body كامل. بين القراءة والكتابة فيه نافذة:
--   تابين مفتوحين، أو تاجر والنشر بيشتغل، واحد بيغطي على التاني — والاتنين بيقولوا «اتحفظت».
--   الدالة دي بتدمج جوه القاعدة على الصف نفسه في جملة واحدة، فمفيش نافذة أصلًا.
--
-- security invoker: الصلاحيات بتاعة اللي بينادي، مش صلاحية الدالة — الـRLS هو اللي بيحدد
--   مين يقدر يعدّل أي صفحة، زي أي update عادي من الشاشة.
create or replace function public.save_store_options(p_page uuid, p_options jsonb)
returns jsonb
language sql
security invoker
set search_path to 'public'
as $$
  update public.landing_pages
     set body = jsonb_set(
                  coalesce(body, '{}'::jsonb),
                  '{options}',
                  coalesce(body -> 'options', '{}'::jsonb) || coalesce(p_options, '{}'::jsonb),
                  true
                )
   where id = p_page
  returning body -> 'options';
$$;

comment on function public.save_store_options(uuid, jsonb) is
  'بتدمج إعدادات المتجر (pixels/currency) على الصف الحالي في جملة واحدة — بدل قراءة في المتصفح وكتابة للجسم كله. بترجع الـoptions بعد الدمج، أو مفيش صف لو الصلاحية منعت أو الصفحة مش موجودة.';

grant execute on function public.save_store_options(uuid, jsonb) to authenticated;
