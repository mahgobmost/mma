-- Back to no push and no Telegram. Nothing in `notifications` changes: the rows were always there.
begin;
drop policy if exists telegram_bindings_update on telegram_bindings;
drop policy if exists telegram_bindings_write on telegram_bindings;
drop policy if exists telegram_bindings_read on telegram_bindings;
drop table if exists telegram_bindings;

drop policy if exists push_subscriptions_delete on push_subscriptions;
drop policy if exists push_subscriptions_update on push_subscriptions;
drop policy if exists push_subscriptions_insert on push_subscriptions;
drop policy if exists push_subscriptions_select on push_subscriptions;
drop table if exists push_subscriptions;
commit;
