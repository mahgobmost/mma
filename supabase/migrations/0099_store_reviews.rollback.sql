-- Undo 0099_store_reviews: the reviews go with the table.
begin;
drop table if exists store_reviews;
commit;
