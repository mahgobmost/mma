-- The plugins screen was empty because the table had no rows: the twelve connectors the spec names
-- were only ever created by hand. A connector that exists in the product but not in the table is a
-- screen that says "مفيش" about a feature the product claims.
--
-- Seeded per workspace, switched off, so nothing starts talking to Meta or Shopify on its own. A row
-- that already exists (same workspace + key) is left exactly as it is: this never overwrites config
-- or turns a connector back on.
insert into plugins (workspace_id, organization_id, key, name, kind, description, enabled, is_builtin)
select w.id, o.id, seed.key, seed.name, seed.kind, seed.description, false, true
from workspaces w
join organizations o on o.id = w.organization_id
cross join (values
  ('meta',       'ميتا (فيسبوك وإنستجرام)', 'channel',  'حملات وصفحات ميتا: قراءة الإنفاق والنتائج ونشر المحتوى.'),
  ('google_ads', 'جوجل إعلانات',            'channel',  'حملات جوجل: الكلمات والإنفاق والتحويلات.'),
  ('tiktok',     'تيك توك',                 'channel',  'حملات تيك توك ومحتوى الفيديو.'),
  ('ga4',        'جوجل أناليتكس 4',         'source',   'زيارات المتجر ومصادرها وسلوك الزائر.'),
  ('shopify',    'شوبيفاي',                 'source',   'منتجات وأوردرات متجر شوبيفاي.'),
  ('woo',        'ووكومرس',                 'source',   'منتجات وأوردرات متجر ووكومرس.'),
  ('salla',      'سلة',                     'source',   'منتجات وأوردرات متجر سلة.'),
  ('zid',        'زد',                      'source',   'منتجات وأوردرات متجر زد.'),
  ('hubspot',    'هب سبوت',                 'tool',     'جهات الاتصال والصفقات في هب سبوت.'),
  ('salesforce', 'سيلز فورس',               'tool',     'العملاء والفرص في سيلز فورس.'),
  ('zapier',     'زابير',                   'tool',     'ربط الشغل بأي خدمة تانية من غير كود.'),
  ('n8n',        'n8n',                     'tool',     'أتمتة داخلية على سيرفرك انت.'),
  ('csv_export', 'تصدير CSV',               'exporter', 'تصدير الأوردرات والمخرجات كملف CSV.'),
  ('sheet_export','تصدير شيت',              'exporter', 'تصدير الأرقام لشيت جوجل.')
) as seed(key, name, kind, description)
where not exists (
  select 1 from plugins p where p.workspace_id = w.id and p.key = seed.key
);

-- A workspace created after this migration gets the same list, so the screen is never empty again.
create or replace function plugins_seed_builtin(target_workspace uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted integer := 0;
  org uuid;
begin
  select organization_id into org from workspaces where id = target_workspace;
  if org is null then
    return 0;
  end if;

  insert into plugins (workspace_id, organization_id, key, name, kind, description, enabled, is_builtin)
  select target_workspace, org, seed.key, seed.name, seed.kind, seed.description, false, true
  from (values
    ('meta',       'ميتا (فيسبوك وإنستجرام)', 'channel',  'حملات وصفحات ميتا: قراءة الإنفاق والنتائج ونشر المحتوى.'),
    ('google_ads', 'جوجل إعلانات',            'channel',  'حملات جوجل: الكلمات والإنفاق والتحويلات.'),
    ('tiktok',     'تيك توك',                 'channel',  'حملات تيك توك ومحتوى الفيديو.'),
    ('ga4',        'جوجل أناليتكس 4',         'source',   'زيارات المتجر ومصادرها وسلوك الزائر.'),
    ('shopify',    'شوبيفاي',                 'source',   'منتجات وأوردرات متجر شوبيفاي.'),
    ('woo',        'ووكومرس',                 'source',   'منتجات وأوردرات متجر ووكومرس.'),
    ('salla',      'سلة',                     'source',   'منتجات وأوردرات متجر سلة.'),
    ('zid',        'زد',                      'source',   'منتجات وأوردرات متجر زد.'),
    ('hubspot',    'هب سبوت',                 'tool',     'جهات الاتصال والصفقات في هب سبوت.'),
    ('salesforce', 'سيلز فورس',               'tool',     'العملاء والفرص في سيلز فورس.'),
    ('zapier',     'زابير',                   'tool',     'ربط الشغل بأي خدمة تانية من غير كود.'),
    ('n8n',        'n8n',                     'tool',     'أتمتة داخلية على سيرفرك انت.'),
    ('csv_export', 'تصدير CSV',               'exporter', 'تصدير الأوردرات والمخرجات كملف CSV.'),
    ('sheet_export','تصدير شيت',              'exporter', 'تصدير الأرقام لشيت جوجل.')
  ) as seed(key, name, kind, description)
  where not exists (
    select 1 from plugins p where p.workspace_id = target_workspace and p.key = seed.key
  );
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

grant execute on function plugins_seed_builtin(uuid) to authenticated, service_role;

-- The screen calls this with no arguments: the workspace is the caller's own, worked out from
-- membership, so a browser never has to name a workspace it should not know about.
create or replace function plugins_seed_builtin()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid;
begin
  select w.id into target
  from workspaces w
  join org_members m on m.organization_id = w.organization_id
  where m.user_id = auth.uid()
  order by w.created_at
  limit 1;
  if target is null then
    return 0;
  end if;
  return plugins_seed_builtin(target);
end;
$$;

grant execute on function plugins_seed_builtin() to authenticated, service_role;
