-- Undo 0097: drop the collection label. Products keep everything else.
alter table store_products
  drop column if exists collection;
