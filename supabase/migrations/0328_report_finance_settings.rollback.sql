-- Rollback for 0327. Dropping the columns loses the fee snapshots already written; that is the point
-- of a rollback of this migration, and the values can be recomputed from the settings that are dropped too.
alter table landing_orders drop column if exists cod_fee;
alter table landing_orders drop column if exists cod_fee_percent;
alter table landing_orders drop column if exists cod_fee_fixed;
drop policy if exists report_finance_settings_write on report_finance_settings;
drop policy if exists report_finance_settings_read on report_finance_settings;
drop table if exists report_finance_settings;
