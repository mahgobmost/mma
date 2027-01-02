-- Rollback لـ0424: السياسات التلاتة بتتشال، والكتابة بترجع للسياسات الحية المقسمة بدور.
begin;
drop policy if exists plugins_write_insert on public.plugins;
drop policy if exists plugins_write_update on public.plugins;
drop policy if exists plugins_write_delete on public.plugins;
commit;
