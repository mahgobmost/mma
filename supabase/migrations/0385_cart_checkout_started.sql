-- ١٥) بداية الدفع على السلة — عمود، ودالة صغيرة بتكتبه.
--
-- المشكلة اللي بيحلها: السلة كانت بتتسجل أول ما العميلة تفتحها أو تكتب رقمها، ومفيش حاجة بتقول إنها
-- **وصلت لخطوة البيانات** وسابت. التاجر كان عنده سلال، ومش عارف مين وصل لمكان الجد ووقف — وده الفرق
-- بين سلة اتفرجت عليها وسلة كانت هتتشتري.
--
-- الرقم اللي بيتكتب هو أول مرة بس: `coalesce` بيحافظ على أول لحظة بدأ فيها الدفع، فمش بيتغيّر كل ما
-- الصفحة تتبعت تاني. `last_seen_at` هو اللي بيتحرك، والفرق بينهم هو اللي بيقول «بدأت ووقفت».
--
-- ليه دالة جديدة مش بارامتر زيادة على `cart_update`: زيادة بارامتر بـdefault بتعمل نسخة تانية من
-- الدالة بنفس الاسم، ونداء الستة بارامترات بيبقى غامض (Postgres بيرفضه: function is not unique).
-- الستورفرنت القديم لسه بينادي `cart_update` بستة، فالدالة دي بتضيف الحقيقة الجديدة من غير ما تلمس
-- عقد الدالة القديمة.
--
-- رقم الميجريشن بيتحدد من اللي بيبني (البند ٣ في القواعد: أي ميجريشن بلا رقم). الملف ده لسه من غير رقم.

begin;

alter table public.store_carts
  add column if not exists checkout_started_at timestamptz;

comment on column public.store_carts.checkout_started_at is
  'أول لحظة وصلت فيها العميلة لخطوة البيانات/الدفع. null = السلة لسه في التصفح. مابيتغيّرش بعد أول مرة.';

create or replace function public.cart_checkout_started(
  p_token text,
  p_workspace uuid,
  p_store uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_rows integer;
begin
  if p_token is null or length(p_token) < 8 then
    raise exception 'invalid_token';
  end if;
  if p_workspace is null or p_store is null then
    raise exception 'cart_scope_required';
  end if;

  -- نفس شرط `cart_update`: السلة على متجر منشور تابع للمساحة نفسها. الزائر بيوصل للدالة دي بالتوكن
  -- بتاعه، فلازم مايقدرش يعلّم سلة على متجر مش منشور ولا في مساحة تانية.
  if not exists (
    select 1 from public.landing_pages p
     where p.id = p_store
       and p.workspace_id = p_workspace
       and p.slug is not null
       and coalesce(jsonb_typeof(p.body->'options'), 'missing') = 'object'
  ) then
    raise exception 'cart_not_found';
  end if;

  update public.store_carts
     set checkout_started_at = coalesce(checkout_started_at, now()),
         last_seen_at = now()
   where token = p_token
     and workspace_id = p_workspace
     and (store_id is null or store_id = p_store);

  get diagnostics v_rows = row_count;
  -- سلة مش موجودة بعد: مفيش حاجة تتعلّم. النداء اللي بعدها (`cart_update`) بيكتب الصف، والزائر
  -- بيكمّل من غير ما يشوف خطأ — الخبر ده مش فلوس.
  if v_rows = 0 then
    return;
  end if;
end;
$function$;

revoke all on function public.cart_checkout_started(text, uuid, uuid) from public;
grant execute on function public.cart_checkout_started(text, uuid, uuid) to anon, authenticated, service_role;

commit;
