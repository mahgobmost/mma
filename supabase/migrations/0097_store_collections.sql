-- A product belongs to a collection the merchant names, so the storefront can show a group of them.
--
-- The column is free text and nullable: a product with no collection is not in a group, which is a
-- different fact from belonging to a group called «الكل». No lookup table yet — a collection is a
-- label the merchant types, and inventing an id space before anyone asked for one would be a table
-- with one column.
alter table store_products
  add column if not exists collection text;

comment on column store_products.collection is 'اسم المجموعة اللي المنتج بيظهر فيها على المتجر. null = مش في مجموعة.';
