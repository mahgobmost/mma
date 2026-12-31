-- DESTRUCTIVE: drops telegram_bindings · push_subscriptions. A rollback that drops a table is destructive by nature — an empty table today can hold rows tomorrow. Requires a backup and an explicit decision.
--
-- `scripts/rollback-guard.mjs` refuses to run it without --i-know-this-deletes-data, and
-- `npm run check` fails if a rollback outside this folder drops a table.
-- Back to no push and no Telegram. Nothing in `notifications` changes: the rows were always there.
drop policy if exists telegram_bindings_update on telegram_bindings;
drop policy if exists telegram_bindings_write on telegram_bindings;
drop policy if exists telegram_bindings_read on telegram_bindings;
drop table if exists telegram_bindings;

drop policy if exists push_subscriptions_delete on push_subscriptions;
drop policy if exists push_subscriptions_update on push_subscriptions;
drop policy if exists push_subscriptions_insert on push_subscriptions;
drop policy if exists push_subscriptions_select on push_subscriptions;
drop table if exists push_subscriptions;
