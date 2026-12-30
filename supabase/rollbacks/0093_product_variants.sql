-- Rollback for 0093: drop the one table it created and nothing else.
--
-- No existing table is touched, so running this returns the database to exactly the shape it had
-- before 0093, whether or not a merchant typed a variant in between.
begin;

drop table if exists store_variants;

commit;
