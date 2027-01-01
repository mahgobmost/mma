-- 0354_customer_consent_no_anon_write — شيل سياسة إدخال anon الميتة، ووصّف الواقع.
--
-- 0349 عملت سياسة إدخال لـanon، بس مانحتش صلاحية INSERT للدور — يعني السياسة كانت على الورق وميتة،
-- والزائر مكانش بيدخل حاجة أصلًا (اتقاس: permission denied for table customer_consent).
--
-- والقرار: الراوت بيكتب الموافقة بمفتاح الخدمة زي landing_orders بالحرف. أي منح لـanon هنا معناه
-- إن أي حد على النت يحقن صفوف موافقة في أي مساحة، لأن شرط السياسة الوحيد كان workspace_id is not null.
-- الموافقة سجل قانوني، مش حاجة تتكتب من غير تحقق.
--
-- فالسياسة بتتشال. الكتابة تبقى service_role (وبيتخطى RLS)، والقراية زي ما هي للأعضاء.


drop policy if exists customer_consent_insert on public.customer_consent;

comment on table public.customer_consent is
  'سجل موافقة العميل على الرسائل: صف لكل إجابة، ومينفعش يتعدل أو يتمسح (append-only). الكتابة من راوت الطلب بمفتاح الخدمة — مش من anon. القراية لأعضاء المساحة بس.';

