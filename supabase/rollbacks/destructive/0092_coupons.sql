-- DESTRUCTIVE: drops coupon_redemptions · coupons. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Rollback for 0092: drop the two tables it created and nothing else.
--
-- The tables are dropped together and in this order because a redemption points at a coupon; the
-- cascade would do it, but saying it here means the rollback reads the same whether or not a row was
-- written between the migration and the rollback. No existing table is touched, so running this
-- returns the database to exactly the shape it had before 0092.

drop table if exists coupon_redemptions;
drop table if exists coupons;

