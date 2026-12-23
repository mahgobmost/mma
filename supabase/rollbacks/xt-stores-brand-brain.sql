-- Rollback for the XT Stores seed: remove exactly the fourteen fields it wrote.
begin;

delete from brand_brain_fields f
using projects p
where f.workspace_id = p.workspace_id and f.project_id = p.id
  and p.product_name = 'ساعة T Ultra' and p.workspace_id::text like '3e3f76cb%'
  and (f.section_key, f.field_key) in (
    ('company','brand_name'),('company','country'),('company','category'),('company','website'),
    ('company','social'),('company','business_model'),('company','market_type'),
    ('products','products'),('offers','offers'),('offers','bundles'),('offers','guarantees'),
    ('market','payment_reality'),('market','logistics_reality'),('audience','persona')
  );

commit;
