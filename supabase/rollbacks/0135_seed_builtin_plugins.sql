-- Undo 0135. Only the seeded rows go: anything the user created or switched on stays.
delete from plugins where is_builtin = true and enabled = false and key in (
  'meta','google_ads','tiktok','ga4','shopify','woo','salla','zid','hubspot','salesforce','zapier','n8n','csv_export','sheet_export'
);
drop function if exists plugins_seed_builtin();
drop function if exists plugins_seed_builtin(uuid);
