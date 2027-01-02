-- Rollback لـ0426: التلات سياسات بتتشال، والمسح بيرجع لسياستهم `for all` اللي كانت.
begin;
drop policy if exists organization_usage_no_delete on public.organization_usage;
drop policy if exists order_contacts_delete_owner on public.order_contacts;
drop policy if exists order_ips_delete_owner on public.order_ips;
commit;
