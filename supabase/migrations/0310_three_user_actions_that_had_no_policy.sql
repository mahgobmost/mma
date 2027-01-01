-- 0310 — تلات أفعال مستخدم حقيقية كانت من غير سياسة (فكانت بتحتاج حساب سيرفر).
--
-- المقيس على الحي: كل الجداول دي عندها INSERT (بشرط إديتور) وعندها قراية، والناقص
-- عملية واحدة بس:
--   landing_templates  ← مفيش UPDATE  (والـstats بتقول 2 update حصلوا فعلًا)
--   playbooks          ← مفيش DELETE
--   store_reviews      ← مفيش DELETE  (وفيه 1 delete حصل فعلًا)
--
-- كل السياسات بنفس نمط باقي الجداول: `is_workspace_editor(workspace_id)`.
-- وحاجات تانية اتفحصت واتقرر إنها **مش** محتاجة سياسة واتسابت للسيرفر عن قصد:
--   order_tracking_events (UPDATE) — سجل تتبّع: 137 insert · **0 update** في تاريخه.
--   prompt_runs (UPDATE)           — 3 insert · **0 update**.
--   coupon_redemptions (UPDATE)    — محتاج قرار: مفيش عمود حالة، فالتعديل غالبًا
--                                    ربط الـorder_id بعد الإنشاء (يفضل في دالة الأوردر).
--   jobs · telegram_bindings · ceo_memory · order_emails — شغل سيرفر.

begin;

drop policy if exists landing_templates_update on public.landing_templates;
create policy landing_templates_update on public.landing_templates
  for update
  to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists playbooks_delete on public.playbooks;
create policy playbooks_delete on public.playbooks
  for delete
  to authenticated
  using (public.is_workspace_editor(workspace_id));

drop policy if exists store_reviews_delete on public.store_reviews;
create policy store_reviews_delete on public.store_reviews
  for delete
  to authenticated
  using (public.is_workspace_editor(workspace_id));

commit;
