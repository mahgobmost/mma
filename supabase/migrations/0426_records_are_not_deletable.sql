-- 0426: السجلات ماتتمسحش من عميل، والمسح اللي ليه معنى يبقى لصاحب المساحة.
--
-- **العيب (مسح وكيل الأمان على `pg_policies` الحية، ٢ يناير):** تمن جداول مفيهاش سياسة `delete`
-- منفصلة، فالسياسة `for all` permissive هي المسار الوحيد للمسح — يعني **أي دور كتابة يقدر يمسح صلب**.
-- وأخطرهم `organization_usage`: سجل استهلاك/فوترة، وصاحبه بيقدر يمسحه بـ`org.manage` — **إنكار استهلاك
-- ومحاسبة**. المسح الدوري (لو لزم) شغل وظيفة خدمة بمفتاح الخدمة، مش صلاحية عميل.
--
-- **اللي في الملف ده:**
-- 1. `organization_usage` — **append-only من العميل:** سياسة restrictive `for delete` بـ`using (false)`
--    بتقفل المسح على كل دور `authenticated` (والـ`service_role` بيتخطى RLS، فالتنظيف الدوري لسه ممكن).
--    الـ`select`/`insert`/`update` بيفضلوا على سياستهم (`org_usage_owner`)، فالعدّاد لسه بيتحدّث.
-- 2. `order_contacts` · `order_ips` — بيانات تتبّع الطلب. المسح **لصاحب المساحة بس**، مش أي عضو:
--    سياسة restrictive `for delete` بتشترط `m.role = 'owner'`.
--
-- **اللي سيبته برّه (وقراره مكتوب هنا):** `product_costs` · `store_rules` · `runs` · `run_stages` ·
-- `notification_reads` — دول **إعدادات وحالة مش سجلات محاسبة**: التكلفة بتتغيّر، القاعدة بتتشال، التشغيل
-- بيتنضف، و«مقروء» حق شخصي بيتشال لما هو عايز. قفل المسح فيهم بيكسر شغل مش بيحمي حاجة.
--
-- Rollback: supabase/migrations/0426_records_are_not_deletable.rollback.sql
begin;

drop policy if exists organization_usage_no_delete on public.organization_usage;
create policy organization_usage_no_delete on public.organization_usage
  as restrictive
  for delete
  to authenticated
  using (false);

drop policy if exists order_contacts_delete_owner on public.order_contacts;
create policy order_contacts_delete_owner on public.order_contacts
  as restrictive
  for delete
  to authenticated
  using (
    exists (
      select 1
        from public.memberships m
       where m.user_id = auth.uid()
         and m.deleted_at is null
         and m.role = 'owner'
         and m.workspace_id = order_contacts.workspace_id
    )
  );

drop policy if exists order_ips_delete_owner on public.order_ips;
create policy order_ips_delete_owner on public.order_ips
  as restrictive
  for delete
  to authenticated
  using (
    exists (
      select 1
        from public.memberships m
       where m.user_id = auth.uid()
         and m.deleted_at is null
         and m.role = 'owner'
         and m.workspace_id = order_ips.workspace_id
    )
  );

commit;
