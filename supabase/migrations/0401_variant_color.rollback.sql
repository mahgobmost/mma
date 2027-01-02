alter table store_variants drop constraint if exists store_variants_color_hex;
alter table store_variants drop column if exists color;
