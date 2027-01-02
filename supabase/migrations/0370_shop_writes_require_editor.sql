-- المشاهد بيقرا، ومايكتبش — في القاعدة نفسها، مش في الشاشة.
--
-- القرار من صاحب النظام: «المشاهد = عضو بقراءة بس: يقرا الأوردرات والعملاء والتقارير، ومايكتبش». والحارس
-- لازم يبقى في السيرفر. اللي اتقاس: سياسات الكتابة على `landing_pages` و`shipping_rates` و
-- `store_shipping_rules` و`blocked_phones` و`landing_orders` كانت بتسأل **«إنت عضو؟»** بس. يعني عضو مشاهدة
-- (أو حساب بيتفرّج) يقدر ينشر صفحة، ويغيّر سعر شحن، ويحظر رقم عميل، ويعدّل أوردر — بند مفتوح على فلوس،
-- مش بند صلاحيات.
--
-- اللي مابيتغيّرش: القراية. `is_workspace_member` فاضلة زي ما هي، فالمشاهد بيفضل يقرا كل حاجة.
-- والراوتس نفسها بقت بتقرا اللي كتبته وترجّع جملة (`publish_failed`: «مش من حقك تعدّل الصفحة دي»)، فالرد
-- اللي بيوصل التاجر كلام مفهوم، مش 200 على صفر صفوف.
--
-- استثناء مقصود: `notification_reads_own` — تعليم إشعار «مقروء» حاجة المستخدم بيعملها على نفسه، ومالهاش
-- علاقة بكتابة على المتجر، فالمشاهد بيفضل يعملها.

-- ١) الصفحات: الإنشاء والتعديل والحذف للمالك والمحرّر بس.
drop policy if exists landing_pages_member_insert on public.landing_pages;
create policy landing_pages_member_insert on public.landing_pages for insert to authenticated
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists landing_pages_member_update on public.landing_pages;
create policy landing_pages_member_update on public.landing_pages for update to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists landing_pages_member_delete on public.landing_pages;
create policy landing_pages_member_delete on public.landing_pages for delete to authenticated
  using (public.is_workspace_editor(workspace_id));

-- ٢) أسعار الشحن: رقم بياخده التاجر من العميل، فمش بند قراية.
drop policy if exists shipping_rates_write on public.shipping_rates;
create policy shipping_rates_write on public.shipping_rates for all to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

drop policy if exists store_shipping_rules_write on public.store_shipping_rules;
create policy store_shipping_rules_write on public.store_shipping_rules for all to authenticated
  using (public.is_workspace_editor(workspace_id))
  with check (public.is_workspace_editor(workspace_id));

-- ٣) حظر رقم عميل: قرار على شخص، وكان بيتاخد من أي عضو.
drop policy if exists blocked_phones_insert on public.blocked_phones;
create policy blocked_phones_insert on public.blocked_phones for insert to authenticated
  with check (public.is_workspace_editor(workspace_id) and (blocked_by is null or blocked_by = auth.uid()));

drop policy if exists blocked_phones_delete on public.blocked_phones;
create policy blocked_phones_delete on public.blocked_phones for delete to authenticated
  using (public.is_workspace_editor(workspace_id));

-- ٤) الأوردرات: تعديل الحالة والفلوس كتابة، والحذف كتابة. (`landing_orders_insert` العام للعميل مش هنا.)
drop policy if exists landing_orders_update on public.landing_orders;
create policy landing_orders_update on public.landing_orders for update to authenticated
  using (workspace_id is not null and public.is_workspace_editor(workspace_id))
  with check (workspace_id is not null and public.is_workspace_editor(workspace_id));

drop policy if exists landing_orders_delete on public.landing_orders;
create policy landing_orders_delete on public.landing_orders for delete to authenticated
  using (workspace_id is not null and public.is_workspace_editor(workspace_id));
