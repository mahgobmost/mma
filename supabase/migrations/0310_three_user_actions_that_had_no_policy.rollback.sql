begin;
drop policy if exists landing_templates_update on public.landing_templates;
drop policy if exists playbooks_delete on public.playbooks;
drop policy if exists store_reviews_delete on public.store_reviews;
commit;
