-- 0298_agent_versions_know_which_text_is_ours — كل نسخة بتعرف: نصنا (بيتصحّح) ولا نص صاحب البراند (مقدّس).
--
-- المشكلة: الكتالوج اتصلّح في `0297` مرة واحدة، وده مش كفاية — أي نص قديم يرجع تاني مايقدرش التطبيق
-- يفرّق بينه وبين نص عدّله صاحب البراند بنفسه، وممنوع نمسح تعديل حد.
--
-- الحل: علم على الصف. `is_builtin_default = true` يعني «النص ده جاي من `catalog.ts`، وصحّحه لو اختلف».
-- و`false` يعني «صاحب البراند كتبه، ومابيتلمسش أبدًا».
--
-- الأعمدة الحقيقية على الحي: `source_text` (هو اللي فيه الداتا)، `is_active` (وفيه unique partial index
-- نسخة فعّالة واحدة لكل تعريف)، `created_by` (الـtrigger بيحطّه `auth.uid()`)، ومفيش `updated_at` ولا
-- `updated_by`. فالتصحيح بيعدّل الصف الفعّال في مكانه — مش بيعمل نسخة جديدة.
--
-- Rollback: supabase/migrations/0298_agent_versions_know_which_text_is_ours.rollback.sql

begin;

alter table public.agent_versions add column if not exists is_builtin_default boolean not null default true;

-- الصفوف الموجودة: اللي محدش كتبها (created_by فاضي) هي نص الزرع → true. واللي ليها كاتب → false،
-- لأن مفيش طريقة نعرف بيها إن كان عدّل النص ولا لأ، والافتراض الآمن إننا مانلمسش.
update public.agent_versions
   set is_builtin_default = (created_by is null)
 where is_builtin_default is distinct from (created_by is null);

-- أي تعديل على النص من غير المسار اللي بيقول «ده تصحيح من الكود» = تعديل صاحب البراند.
create or replace function public.agent_versions_mark_custom()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.source_text is distinct from old.source_text
     and coalesce(current_setting('bm.builtin_correction', true), '') <> 'on'
  then
    new.is_builtin_default := false;
  end if;
  return new;
end
$function$;

drop trigger if exists agent_versions_mark_custom on public.agent_versions;
create trigger agent_versions_mark_custom
before update on public.agent_versions
for each row execute function public.agent_versions_mark_custom();

-- مسار التصحيح الوحيد: التطبيق بيبعت نص `catalog.ts`، والدالة بتعلّم العملية إنها تصحيح (فالـtrigger
-- مابيقلبهاش لـfalse)، وبترفض الصفوف اللي `is_builtin_default = false`.
-- security invoker: RLS بتاعت الجدول شغالة، فمحتاج `is_workspace_editor` — مفيش سر ومفيش تجاوز.
create or replace function public.correct_builtin_agent_text(p_agent_definition_id uuid, p_source_text text)
returns boolean
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  n integer := 0;
begin
  if coalesce(length(btrim(p_source_text)), 0) = 0 then
    return false;
  end if;
  perform set_config('bm.builtin_correction', 'on', true);
  update public.agent_versions
     set source_text = p_source_text
   where agent_definition_id = p_agent_definition_id
     and is_active
     and is_builtin_default;
  get diagnostics n = row_count;
  perform set_config('bm.builtin_correction', 'off', true);
  return n > 0;
end
$function$;

revoke all on function public.correct_builtin_agent_text(uuid, text) from public, anon;
grant execute on function public.correct_builtin_agent_text(uuid, text) to authenticated;

commit;
