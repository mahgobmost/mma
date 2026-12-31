-- Every agent in the roster was named «ROLE» — forty-seven rows with the same word, so the runs screen,
-- the decisions screen and every report said «ROLE» where a person's job should be.
--
-- The name is derived from the agent's own key (`quality_reviewer` → «مراجع الجودة»), which is the only
-- thing on the row that was ever meant to describe it. A key whose words are not in this table keeps a
-- readable form of itself rather than the placeholder.

update public.agent_definitions d
   set title = coalesce(
     (
       select string_agg(
         coalesce(
           case w.word
             when 'agent' then 'وكيل'
             when 'writer' then 'كاتب'
             when 'copywriter' then 'كاتب كوبي'
             when 'researcher' then 'باحث'
             when 'research' then 'بحث'
             when 'strategist' then 'استراتيجي'
             when 'strategy' then 'استراتيجية'
             when 'planner' then 'مخطّط'
             when 'planning' then 'تخطيط'
             when 'designer' then 'مصمم'
             when 'design' then 'تصميم'
             when 'analyst' then 'محلّل'
             when 'analysis' then 'تحليل'
             when 'reviewer' then 'مراجع'
             when 'review' then 'مراجعة'
             when 'qa' then 'الجودة'
             when 'quality' then 'الجودة'
             when 'editor' then 'محرر'
             when 'editing' then 'تحرير'
             when 'critic' then 'ناقد'
             when 'judge' then 'حَكَم'
             when 'scout' then 'مستكشف'
             when 'market' then 'السوق'
             when 'marketing' then 'التسويق'
             when 'media' then 'الميديا'
             when 'buyer' then 'المشتريات'
             when 'sales' then 'المبيعات'
             when 'content' then 'المحتوى'
             when 'copy' then 'الكوبي'
             when 'brand' then 'البراند'
             when 'product' then 'المنتج'
             when 'offer' then 'العرض'
             when 'pricing' then 'التسعير'
             when 'price' then 'السعر'
             when 'audience' then 'الجمهور'
             when 'persona' then 'الشخصية'
             when 'creative' then 'الإبداع'
             when 'ads' then 'الإعلانات'
             when 'ad' then 'الإعلان'
             when 'campaign' then 'الحملة'
             when 'landing' then 'اللاندنج'
             when 'page' then 'الصفحة'
             when 'store' then 'المتجر'
             when 'shop' then 'المتجر'
             when 'order' then 'الأوردر'
             when 'orders' then 'الأوردرات'
             when 'shipping' then 'الشحن'
             when 'delivery' then 'التوصيل'
             when 'returns' then 'المرتجعات'
             when 'customer' then 'العميل'
             when 'support' then 'الدعم'
             when 'finance' then 'المالية'
             when 'budget' then 'الميزانية'
             when 'profit' then 'الربح'
             when 'growth' then 'النمو'
             when 'experiment' then 'التجربة'
             when 'test' then 'اختبار'
             when 'seo' then 'السيو'
             when 'social' then 'السوشيال'
             when 'email' then 'الإيميل'
             when 'whatsapp' then 'واتساب'
             when 'video' then 'الفيديو'
             when 'script' then 'السكربت'
             when 'hook' then 'الهوك'
             when 'angle' then 'الزاوية'
             when 'lead' then 'الليد'
             when 'leads' then 'الليدز'
             when 'funnel' then 'الفانل'
             when 'conversion' then 'التحويل'
             when 'retention' then 'الاحتفاظ'
             when 'ops' then 'التشغيل'
             when 'operations' then 'التشغيل'
             when 'report' then 'التقرير'
             when 'reporting' then 'التقارير'
             when 'data' then 'البيانات'
             when 'insight' then 'الرؤى'
             when 'insights' then 'الرؤى'
             when 'competitor' then 'المنافس'
             when 'competitors' then 'المنافسين'
             when 'trend' then 'الترند'
             when 'trends' then 'الترند'
             when 'idea' then 'الفكرة'
             when 'ideas' then 'الأفكار'
             when 'brief' then 'البريف'
             when 'concept' then 'المفهوم'
             when 'messaging' then 'الرسالة'
             when 'positioning' then 'التمركز'
             when 'identity' then 'الهوية'
             when 'visual' then 'البصري'
             when 'motion' then 'الموشن'
             when 'ui' then 'الواجهة'
             when 'ux' then 'التجربة'
             when 'checkout' then 'الدفع'
             when 'cart' then 'السلة'
             when 'inventory' then 'المخزون'
             when 'supplier' then 'المورّد'
             when 'sourcing' then 'التوريد'
             when 'legal' then 'القانوني'
             when 'policy' then 'السياسات'
             when 'policies' then 'السياسات'
             when 'faq' then 'الأسئلة'
             when 'final' then 'النهائي'
             when 'master' then 'الرئيسي'
             when 'senior' then 'أول'
             when 'junior' then 'مبتدئ'
             when 'assistant' then 'مساعد'
             when 'manager' then 'مدير'
             when 'director' then 'مدير'
             when 'head' then 'رئيس'
             when 'chief' then 'رئيس'
             when 'specialist' then 'متخصص'
             when 'expert' then 'خبير'
             when 'auditor' then 'مدقّق'
             when 'audit' then 'التدقيق'
             when 'validator' then 'مدقّق'
             when 'validator_agent' then 'مدقّق'
             when 'builder' then 'بنّاء'
             when 'generator' then 'مولّد'
             when 'summarizer' then 'ملخّص'
             when 'translator' then 'مترجم'
             else w.word
           end,
           w.word
         ),
         ' '
         order by w.ord
       )
         from regexp_split_to_table(lower(d.key), '_') with ordinality as w(word, ord)
     ),
     d.title
   ),
   updated_at = now()
 where d.title = 'ROLE' or d.title is null or btrim(d.title) = '';

-- The placeholder is gone; a name that is still the raw key is better than «ROLE» but worth seeing.
do $$
declare n int;
begin
  select count(*) into n from public.agent_definitions where title = 'ROLE';
  raise notice 'agents still named ROLE: %', n;
end $$;
