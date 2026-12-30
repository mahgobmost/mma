# Migration stamps

The ledger of what has actually been applied to `ngxfuixevxvzkibikhub`, and what proves it.
A row is only marked **متحقق** when a probe ran against the live database after the apply and
found the migration's own object. A row with no probe says so instead of assuming.

**الرقم الحر اللي بعده: `0030`** — أي ميجريشن جديد ياخد الرقم ده، ويقول للعميل قبل ما يتطبق.

| # | الملف | الرولباك | الحالة | الدليل (فحص ٢٠٢٦-١٢-٢٤) |
|---|---|---|---|---|
| 0001–0017 | `0001_init.sql` … `0017_brand_brain_catalog_guard.sql` | `rollbacks/` | مطبّق قبل كده | الجداول والدوال موجودة (brand_brain_fields, brand_brain_versions, approvals, audit_log, bb_write, has_permission …) |
| 0018 | `0018_stage_calls.sql` | `rollbacks/0018_stage_calls.sql` | متحقق | `stage_calls` موجود (1) |
| 0019 | `0019_quota_pause_enum.sql` | `rollbacks/0019_quota_pause.sql` | متحقق | `run_status` فيه القيمة `paused_quota` (1) |
| 0020 | `0020_quota_pause_trigger.sql` | `rollbacks/0019_quota_pause.sql` | متحقق | `guard_run_transition` بيقبل `paused_quota` (الدالة اتستبدلت، مفيش تريجر جديد باسم) |
| 0021–0024 | برومتات v2 | `rollbacks/` | مطبّق | `prompt_registry` فيه 16 برومت v1 للوكلاء (8–23) |
| 0022–0023 | الكتالوج | `rollbacks/` | متحقق | `brand_brain_field_defs` = 93 · `brand_brain_sections` = 16 |
| 0025 | `0025_offer_architect.sql` | `rollbacks/0025_offer_architect.sql` | متحقق | `agent_27` موجود في 4 ورش · حدود المراحل 1..27 |
| 0026 | `0026_stage_numbers_in_prompts.sql` | `rollbacks/0026_stage_numbers_in_prompts.sql` | مطبّق | نصوص البرومتات فيها أرقام المراحل الجديدة |
| 0027 | `0027_workspaces_missing_three_agents.sql` | `rollbacks/0027_workspaces_missing_three_agents.sql` | متحقق | 4 ورش × 20 وكيل = 80 تعريف، كلهم 8→27 |
| 0028 | `0028_stage_output_text.sql` | `rollbacks/0028_stage_output_text.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٤ | `stage_outputs.reasoning` (text, nullable) و`recommendations` (jsonb, nullable) موجودين (2) + الكومنتات مطابقة للملف |

## إجراء التطبيق اللي اتبعناه في 0028

1. الملف مكتوب بـ`begin; … commit;` جوّاه، والرولباك في `supabase/rollbacks/` مش في `migrations/`.
2. فحص قبل التنفيذ: الأعمدة مش موجودة (0)، عدد أعمدة `stage_outputs` = 12، صفوف المخرجات = 20،
   حدود `stage_no` = 1..27.
3. **الرولباك اتنفّذ فعلًا جوه ترانزاكشن مرجوعة**: بعد التطبيق 2 أعمدة، بعد الرولباك 0، وبعدين `rollback`.
4. التطبيق: محتوى الملف كما هو في ترانزاكشن واحدة.
5. تحقق بعد التطبيق: العمودين موجودين بأنواعهم و`is_nullable=YES`، والكومنتات زي الملف.
6. إثبات الكتابة: صف اتعدّل بـ`reasoning` و`recommendations` جوه ترانزاكشن، واتقرأ صح، وبعدين `rollback`
   (مفيش بيانات تجربة سايبة في القاعدة).
| 0029 | `0029_stage_outputs_project.sql` | `rollbacks/0029_stage_outputs_project.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ | `stage_outputs.project_id` (uuid, NOT NULL) موجود · ٣٠ مخرج على ٢ مشروع · صفر صف بلا مشروع |
| 0030 | `0030_jobs_schedules_notifications.sql` | `rollbacks/0030_jobs_schedules_notifications.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ | `jobs` · `schedules` · `notifications` موجودين (٣ صفوف في `information_schema.tables`) · RLS مفعّل · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0030.json` |

> **التالي:** أول رقم حر بعد `0030` هو **`0031`**.
| 0031 | `0031_playbooks_and_ceo_memory.sql` | `rollbacks/0031_playbooks_and_ceo_memory.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ | `playbooks` · `ceo_memory` موجودين (٢ صفوف في `information_schema.tables`) · RLS مفعّل · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0031.json` |

> **التالي:** أول رقم حر بعد `0031` هو **`0032`**.
| 0032 | `0032_playground_and_benchmarks.sql` | `rollbacks/0032_playground_and_benchmarks.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ | `prompt_runs` · `benchmark_cases` · `benchmark_runs` موجودين (٣ صفوف في `information_schema.tables`) · RLS مفعّل · snapshot: `supabase/snapshots/2026-12-25-before-0032.json` |

> **التالي:** أول رقم حر بعد `0032` هو **`0033`**.
| 0033 | `0033_plugins.sql` | `rollbacks/0033_plugins.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ ٠٩:٣١ | `plugins` · `plugin_runs` موجودين (الجداول ٣٧ → ٣٩) · ٢ سياسة RLS (`plugins_all` · `plugin_runs_all`) · صفر صفوف في الجدولين · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0033.json` · مفيش صف قديم اتغيّر: `run_stages` ١٠٧ · `runs` ٦ · `stage_calls` ١٨٥ · `stage_outputs` ٦٠ · `notifications` ٣٥ · `playbooks` ١ (زي الـsnapshot بالحرف) |

> **التالي:** أول رقم حر بعد `0033` هو **`0034`**.

| 0034 | `0034_experiments.sql` | `rollbacks/0034_experiments.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ | جداول التجارب موجودة وقابلة للقراءة بحساب المالك · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0034.json` |

> **التالي:** أول رقم حر بعد `0034` هو **`0035`**.
| 0035 | `0035_layer_runs_and_copies.sql` | `rollbacks/0035_layer_runs_and_copies.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ ١٣:١٢ | `layer_runs` · `copy_drafts` موجودين (الجداول ٤١ → ٤٣) · ٢ سياسة RLS · الجدولين صفر صفوف وقت التطبيق · `run_stages` ١٠٧ · صفوف البريند ٤١ (زي الـsnapshot) · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0035.json` |

> **التالي:** أول رقم حر بعد `0035` هو **`0036`**.

| 0036 | `0036_landing_pages.sql` | `rollbacks/0036_landing_pages.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ ١٥:١٤ | `landing_pages` موجود (الجداول ٤٣ → ٤٤) · ١٤ عمود · سياسة RLS واحدة · `relrowsecurity = true` · الجدول ٠ صفوف وقت التحقق · `run_stages` ١٠٧ · `copy_drafts` ١٠٠ · `layer_runs` ٥ (زي الـsnapshot) · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0036.json` |

> **التالي:** أول رقم حر بعد `0036` هو **`0037`**.

| 0037 | `0037_chain_runs.sql` | `rollbacks/0037_chain_runs.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ ١٥:٥٤ | `chain_runs` موجود (الجداول ٤٤ → ٤٥) · ١٣ عمود · سياسة RLS واحدة · `relrowsecurity = true` · ٠ صفوف وقت التحقق · `copy_drafts` ١٥٠ · `layer_runs` ٥ · `landing_pages` ١ · `run_stages` ١٠٧ (زي الـsnapshot) · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0037.json` |

> **التالي:** أول رقم حر بعد `0037` هو **`0038`**.

| 0038 | `0038_copy_provenance.sql` | `rollbacks/0038_copy_provenance.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ ١٦:٤٠ | `copy_drafts` + ٣ أعمدة نص nullable (`framework` · `angle` · `hook_type`) · الأعمدة ١٣ → ١٦ · الجداول ٤٥ (زي الـsnapshot) · `copies` ١٥٠ · `chain_runs` ١٨ وقت التحقق · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0038.json` |

> **التالي:** أول رقم حر بعد `0038` هو **`0039`**.

| 0039 | `0039_copy_combination.sql` | `rollbacks/0039_copy_combination.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ ١٧:١٥ | `copy_drafts` + ٥ أعمدة نص nullable (`segment` · `awareness` · `objection` · `platform` · `combination`) + إندكس `copy_drafts_combination_idx` · الأعمدة ١٦ → ٢١ · الفهرس موجود (١) · الجداول ٤٥ (زي الـsnapshot) · `copy_drafts` ١٧٦ · `chain_runs` ١٨ · `layer_runs` ٥ وقت التحقق · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0039.json` |

> **التالي:** أول رقم حر بعد `0039` هو **`0040`**.

| 0041 | `0041_hook_templates.sql` | `rollbacks/0041_hook_templates.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٢٥ ١٨:١٢ | `hook_templates` + `vocab_values` موجودين · RLS مفعّل وسياسة لكل جدول · **١٦٤٢٠ قالب** في الجدول (اللي فيهم slots من ٥٧٦٠٠) · **٤٧٩ قيمة مفردات** في ٩ صناديق · التحميل من `public/library`/الملف عبر REST بدفعات ٤٠٠ · snapshot قبل التطبيق: `supabase/snapshots/2026-12-25-before-0041.json` |

> **التالي:** أول رقم حر بعد `0041` هو **`0042`**. (`0040` مكتوب وجاهز ومش مطبّق — `hook_library` للصفوف المرجعية.)

| 0095 | `0095_order_amount_parts.sql` | `rollbacks/0095_order_amount_parts.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٣٠ ١٠:٤٣ | `landing_orders` + عمودين: `quantity integer` و `unit_price numeric(12,2)` — الاتنين nullable وبلا default · الفحص على اللايف بعد التطبيق: `orders_total` ١٩ · `qty_set` ٠ (مفيش صف اتغيّر) · sha256 `78425fde2138036aeabe291e6723a7f92aaaf0f8fa9c210e5f1701072149ee03` · snapshot قبل التطبيق: مفيش — إضافة أعمدة nullable بس، صفر كتابة على صفوف موجودة |

> **التالي:** أول رقم حر بعد `0095` هو **`0096`**. (الصفوف `0042`–`0094` ناقصة من الليدجر ده — الميجريشنات دي مطبّقة بس مش مسجّلة هنا؛ يتسجلوا في بند لوحده.)
