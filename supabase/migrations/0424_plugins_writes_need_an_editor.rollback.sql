-- Rollback لـ0424: السياسة المقيدة بتتشال، والنظام بيرجع لقاعدة `0033` (عضوية بس).
begin;
drop policy if exists plugins_writer_only on public.plugins;
commit;
