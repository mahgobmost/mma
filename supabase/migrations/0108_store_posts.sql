-- المدونة: مقالات بيكتبها التاجر، وبتظهر على المتجر لما ينشرها.
--
-- المقال مش صفحة لاندنج. صفحة اللاندنج بتبيع حاجة واحدة وبيمشي عليها مولّد الصفحة؛ المقال كلام بيتقرا،
-- بيكتبه إنسان، وبيتعاد تحريره شهور بعد النشر. عشان كده جدول مستقل بدل ما نحمّل `landing_pages` معنى تاني.
--
-- قاعدتين في الجدول:
--   * `status` بس قيمتين — `draft` و`published` — و`published_at` بيتكتب أول نشر ومابيتغيرش بعد كده، فالمقال
--     اللي اتراجع مش بيقول إنه اتنشر النهارده؛
--   * `slug` فريد داخل المتجر، واللي بيظهر في اللينك. العربي مسموح فيه: اللينك بيتشفّر في المتصفح، والاسم
--     العربي أوضح لصاحبه من `post-3f9a`.
begin;

create table if not exists store_posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  title text not null,
  slug text not null,
  -- السطر اللي بيتقرا تحت العنوان في القايمة وعلى المتجر.
  excerpt text,
  -- نص المقال كما كتبه صاحبه. Markdown، ومش بيتحوّل هنا: التحويل بيحصل وقت العرض.
  body text not null default '',
  cover_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists store_posts_slug_idx on store_posts (workspace_id, lower(slug));
create index if not exists store_posts_ws_idx on store_posts (workspace_id, created_at desc);
create index if not exists store_posts_live_idx on store_posts (workspace_id, published_at desc) where status = 'published';

alter table store_posts enable row level security;

drop policy if exists store_posts_read on store_posts;
create policy store_posts_read on store_posts for select to authenticated
  using (is_workspace_member(workspace_id));

-- الزائر بيقرا المقال المنشور بس. المسودة مش موجودة بالنسبة له، حتى لو عنده اللينك.
drop policy if exists store_posts_public_read on store_posts;
create policy store_posts_public_read on store_posts for select to anon
  using (status = 'published');

drop policy if exists store_posts_insert on store_posts;
create policy store_posts_insert on store_posts for insert to authenticated
  with check (is_workspace_editor(workspace_id));

drop policy if exists store_posts_update on store_posts;
create policy store_posts_update on store_posts for update to authenticated
  using (is_workspace_editor(workspace_id))
  with check (is_workspace_editor(workspace_id));

drop policy if exists store_posts_delete on store_posts;
create policy store_posts_delete on store_posts for delete to authenticated
  using (is_workspace_editor(workspace_id));

grant select, insert, update, delete on store_posts to authenticated;
grant select on store_posts to anon;

commit;
