-- الرابط (slug) بقى عمود في `landing_pages`، مش حقل جوه الـJSON.
--
-- كان عايش في `body->>slug` وبس. النتيجة: صفحة ضاع جسمها مبقاش فيه مكان نجيب منه رابطها، وزرار
-- «أصلح الصفحة» كان مستحيل يشتغل من غير ما المستخدم يكتب الرابط بإيده. وعمليات البحث بالرابط
-- (`where p.body->>'slug' = ...`) كانت بتقرا JSON في كل صف بدل فهرس.
--
-- الكتابة بتتحفظ بالعمود من مكان واحد: trigger على INSERT/UPDATE. مفيش كود في التطبيق بيتغيّر،
-- ومفيش مسار جديد يقدر يكتب جسم من غير ما العمود يتحدّث معاه.

alter table public.landing_pages add column if not exists slug text;

-- تعبئة الصفوف السليمة من الجسم نفسه. الصفوف اللي جسمها فاضي بتفضل null — ومش بنخترع لها رابط.
update public.landing_pages
   set slug = nullif(btrim(body->>'slug'), '')
 where slug is null
   and body ? 'slug'
   and nullif(btrim(body->>'slug'), '') is not null;

create or replace function public.landing_pages_slug_sync()
returns trigger language plpgsql as $$
begin
  -- الجسم هو المصدر: أي كتابة للجسم بتحدّث العمود. لو الجسم مبقاش فيه رابط، العمود بيفضل زي ما
  -- هو بدل ما يتمسح — الرابط اللي اتعرف مرة مينفعش يضيع من كتبة ناقصة.
  if new.body ? 'slug' and nullif(btrim(new.body->>'slug'), '') is not null then
    new.slug := btrim(new.body->>'slug');
  end if;
  return new;
end $$;

drop trigger if exists landing_pages_slug_sync on public.landing_pages;
create trigger landing_pages_slug_sync
  before insert or update of body on public.landing_pages
  for each row execute function public.landing_pages_slug_sync();

-- الرابط فريد **عالميًا**، مش لكل مساحة: لينك المتجر `/s/<slug>` مالهوش مساحة في الرابط، فلو
-- متجرين خدوا نفس الكلمة، الرابط بيفتح واحد منهم بس والتاني بيبقى متجر مخفي. الفهرس على الشكل
-- اللي المقارنة بتحصل بيه فعلًا: حروف صغيرة بلا مسافات — «Nour» و«nour» رابط واحد.
create unique index if not exists landing_pages_slug_global
  on public.landing_pages (lower(btrim(slug)))
  where slug is not null;

do $$
declare filled int; empty int;
begin
  select count(*) filter (where slug is not null), count(*) filter (where slug is null)
    into filled, empty
    from public.landing_pages;
  raise notice 'صفحات ليها رابط: % · من غير رابط: %', filled, empty;
end $$;
