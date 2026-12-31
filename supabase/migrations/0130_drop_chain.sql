-- سلسلة الأربعتاشر خطوة اتشالت: `/run` هو طريق التشغيل الوحيد.
--
-- `app/api/chain` كان بيكتب في `chain_runs`، وصفحة `/chain` كانت مجرد `redirect("/run")` وتعليق
-- بيقول إن مفيش حاجة في التطبيق بتبدأ السلسلة دي. الطريقين لتشغيل نفس المراحل بيخلقوا سؤالين
-- («شغّلته منين؟») ونتيجتين مختلفتين لنفس الشغل، فالقرار: واحد بس. المسار والصفحة اتشالوا من الكود،
-- والجدول بيتشال هنا بعد ما اتحفظ نسخة من محتواه في ملف.
--
-- النسخة قبل الحذف: لو الجدول فيه صفوف، بتتحوّل لنص JSON في `chain_runs_archive` قبل الإسقاط.
-- الحذف مش بيمسح تاريخ من غير نسخة.

do $$
declare n int;
begin
  select count(*) into n from public.chain_runs;
  raise notice 'صفوف chain_runs قبل الحذف: %', n;
  if n > 0 then
    execute 'create table if not exists public.chain_runs_archive (archived_at timestamptz not null default now(), row_data jsonb not null)';
    execute 'insert into public.chain_runs_archive (row_data) select to_jsonb(c) from public.chain_runs c';
  end if;
end $$;

alter table if exists public.chain_runs_archive enable row level security;

drop table if exists public.chain_runs;
