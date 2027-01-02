begin;
drop function if exists store_return_line_for(uuid, uuid, uuid);
drop function if exists store_return_add_item(uuid, uuid, integer, boolean);
drop index if exists store_return_items_line_idx;
alter table store_return_items drop column if exists order_item_id;
commit;
