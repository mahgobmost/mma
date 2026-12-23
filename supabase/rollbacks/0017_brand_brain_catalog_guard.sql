-- Rollback for 0017_brand_brain_catalog_guard.
-- Removes the guard and its trigger. Rows already written keep their keys: a guard is
-- not a migration of existing data, and deleting someone's field to restore a trigger
-- would be a bigger change than the one being undone.

drop trigger if exists brand_brain_fields_catalog_guard on brand_brain_fields;
drop function if exists guard_brand_brain_field_key();
