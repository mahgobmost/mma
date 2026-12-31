-- المشروع النشط بيتسجل في الداتابيز، مش في المتصفح بس.
--
-- الكوكي `mma-active-project` بتخلّي اختيار المستخدم يفضل بين الشاشات، لكنها في المتصفح: السيرفر
-- والـcron مش شايفينها. أي شغل مجدول لازم يعرف «المشروع اللي بيتشغل عليه» من القاعدة.
--
-- العمود في `organization_settings` مش في `profiles`: المشروع بيتخص المؤسسة والشغل اللي ماشي،
-- ومين ما فتح الشاشة بيلاقي نفس الاختيار. `on delete set null` عشان مسح مشروع ميسيبش معرّف ميت.

alter table public.organization_settings
  add column if not exists active_project_id uuid references public.projects(id) on delete set null;

comment on column public.organization_settings.active_project_id is
  'آخر مشروع اختاره المستخدم — الشاشات بتقراه من الكوكي، والـcron بيقراه من هنا.';

-- صف الإعدادات ممكن مايكونش موجود لمؤسسة جديدة؛ القراءة بترجع null وساعتها الـcron بيقف بنظافة.
