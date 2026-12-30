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

### الصفوف `0042`–`0094` — اتملت بالفحص المباشر (٢٠٢٦-١٢-٣٠ ١٠:٥٦)

كل صف اتحط بعد فحص على الداتابيز نفسها (`ngxfuixevxvzkibikhub`): ١٢٠ أوبجكت من ملفات الميجريشنات اتفحصوا (`to_regclass` · `information_schema.columns` · `pg_proc` · `pg_indexes`) + ٧٦ فحص تاني للسياسات والترiggerات والباكتات وقيم الـenum، وكمان فحص بيانات للميجريشنات اللي مفيهاش أوبجكت. الصفوف اللي الفحص مقدرش يثبتها مكتوب عليها **غير مؤكد**، واللي غايب فعلاً مكتوب عليها **مش مطبّق**.

| 0042 | `0042_landing_orders.sql` | `rollbacks/0042_landing_orders.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 4 أوبجكت من الملف موجودين على الداتابيز (index:landing_orders_created_idx · policy:landing_orders.landing_orders_insert · policy:landing_orders.landing_orders_read …) · sha256 `34c26d298b05c394dd7bb87e02554ad93f04d716c92cbbea0da71cbda35c1269` |
| 0043 | `0043_landing_public_read.sql` | `rollbacks/0043_landing_public_read.sql` | متحقق · اتشال بعدها بقرار | `landing_pages_public_read` مش موجود على الداتابيز، و`0065` بيدروپه عن قصد (القراءة العامة بقت من السيرفر بمفتاح الخدمة) — الغياب هو الصح · sha256 `e8d128fad53420746320fceb20e70f2abb971e544a1afabda00fb7cb39c205c0` |
| 0044 | `0044_landing_order_total.sql` | `rollbacks/0044_landing_order_total.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (column:landing_orders.total) · sha256 `0f7d12279da70cc827db16c03c7c6ddc045afa8676524f89835663c9d0e9547b` |
| 0045 | `0045_landing_templates.sql` | `rollbacks/0045_landing_templates.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 5 أوبجكت من الملف موجودين على الداتابيز (index:landing_templates_ws_idx · policy:landing_templates.landing_templates_delete · policy:landing_templates.landing_templates_read …) · sha256 `8efcea16a5b1f96c2ccfc46ba90693ef4b1b46186b37ebdeb3c16e50497cf5a5` |
| 0046 | `0046_project_plans.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 8 أوبجكت من الملف موجودين على الداتابيز (index:project_plans_one_approved · index:project_plans_project_idx · index:project_plans_ws_idx …) · sha256 `455fd08b876cb8d5503adf552ece6a3bd66c336a00148626729bfc53f6d9d127` |
| 0047 | `0047_workflows.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 8 أوبجكت من الملف موجودين على الداتابيز (index:workflows_one_active · index:workflows_project_idx · index:workflows_ws_idx …) · sha256 `d1b1393c35bde1452dcf3e8d94d0b347a6b6305fc259de41a2f6bdfb397f2340` |
| 0048 | `0048_jobs_cancel.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 3 أوبجكت من الملف موجودين على الداتابيز (column:jobs.canceled_at · column:jobs.canceled_by · index:jobs_canceled_idx) · sha256 `34b1cdeb9816e64f9ef0049a771a82ac09aec23c4484df780a925036b2ac10d9` |
| 0049 | `0049_org_settings.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 7 أوبجكت من الملف موجودين على الداتابيز (index:organization_api_keys_org_idx · policy:organization_api_keys.organization_api_keys_read · policy:organization_api_keys.organization_api_keys_write …) · sha256 `f33c5d3b239cc4c06132668553deb1b71010df302c3dd342d35e792057229067` |
| 0050 | `0050_project_assets.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 6 أوبجكت من الملف موجودين على الداتابيز (index:project_assets_lineage_idx · index:project_assets_project_idx · policy:project_assets.project_assets_read …) · sha256 `a9ab2839706a159e851656d634bce8f176470c0e5a5e4075f443119fce62f3a0` |
| 0051 | `0051_agent_library.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 3 أوبجكت من الملف موجودين على الداتابيز (column:agent_definitions.category · column:agent_definitions.shared · index:agent_definitions_category_idx) · sha256 `8281214cc122d61b9c9fb61efaf70dc17dd89f6185b829142bc95634076a6929` |
| 0052 | `0052_peer_reviews.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 4 أوبجكت من الملف موجودين على الداتابيز (index:peer_reviews_run_idx · policy:peer_reviews.peer_reviews_read · policy:peer_reviews.peer_reviews_write …) · sha256 `13d72d36ba240e79ba9206be93203ba7d4c55748f3fb8016726dcdc0526e7e9c` |
| 0053 | `0053_stage_tool_decisions.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (column:stage_outputs.tool_decisions) · sha256 `5a7e57d3d4b8738dd23f21ae03f8e6f06ce822a256b158673da8e72f4825e805` |
| 0054 | `0054_playbook_stage_keys.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (column:playbooks.stage_keys) · sha256 `43581c746d5055e0ff5f47e988e1354a41dddf380ef3ea532d3ea5f3a4b2b53f` |
| 0055 | `0055_stage_calls_agent_version.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 2 أوبجكت من الملف موجودين على الداتابيز (column:stage_calls.agent_version_id · index:stage_calls_version_idx) · sha256 `19311496540df762697c3d8dd9d6577cf15243442b045a63c229cd75ee1f64dc` |
| 0056 | `0056_agent_version_memory_validation_tests.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 3 أوبجكت من الملف موجودين على الداتابيز (column:agent_versions.memory · column:agent_versions.tests · column:agent_versions.validation) · sha256 `ae1ff9f5c967e81e2aba3ebbdc8749d229f07b8b36a25dd30a91a6ac39a2c112` |
| 0057 | `0057_agent_version_contract_fields.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 3 أوبجكت من الملف موجودين على الداتابيز (column:agent_versions.approval · column:agent_versions.escalation · column:agent_versions.retry) · sha256 `3417c2733d39bebd4013c2baf1326d506576f290a0b8e28d905dacd86c6e84d5` |
| 0058 | `0058_exports_bucket.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 3 أوبجكت من الملف موجودين على الداتابيز (bucket:exports · policy:objects.exports_deny_anon · policy:objects.exports_deny_authenticated) · sha256 `b4115fbe1bac6691c7e77e37fb539deb09000f69bb94a3914f62daae3c1f94c0` |
| 0059 | `0059_cod_tracking.sql` | `rollbacks/0059_cod_tracking.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 10 أوبجكت من الملف موجودين على الداتابيز (column:landing_orders.cancelled_at · column:landing_orders.cod_collected · column:landing_orders.confirmed_at …) · sha256 `6825013267a8b928a2f1749ea9fa12b91de801392a6dcde7dfd8f4be92f6f86d` |
| 0060 | `0060_landing_media_bucket.sql` | — (مفيش) | متحقق · اتشال بعدها بقرار | سياسة «landing media read» مش موجودة، و`0081` بيدروپها؛ مكانها «landing media read own folder» موجودة · sha256 `eb41f5304da5e3b4247c6ed5ce6a27b52d8db02a73cb76d86a1cfe5a4aef20b9` |
| 0061 | `0061_landing_orders_scope.sql` | `rollbacks/0061_landing_orders_scope.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 5 أوبجكت من الملف موجودين على الداتابيز (column:landing_orders.workspace_id · index:landing_orders_workspace_idx · policy:landing_orders.landing_orders_read …) · sha256 `e93fee2303e79a20864f1195414818dbc6e83f2a1f17a375a8d19d6de1b1c646` |
| 0062 | `0062_shipping_rates_and_order_notes.sql` | `rollbacks/0062_shipping_rates_and_order_notes.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 6 أوبجكت من الملف موجودين على الداتابيز (column:landing_orders.notes · column:landing_orders.shipping · index:shipping_rates_workspace_idx …) · sha256 `9f4869ac43fb1c7e2e4f8cf0d550bb69d4e1b9cb628efc6e81420cc17c3527b2` |
| 0063 | `0063_order_status_cancelled.sql` | `rollbacks/0063_order_status_cancelled.sql` | متحقق | صفر صف بـ`status='canceled'` على `landing_orders` (الفحص ٢٠٢٦-١٢-٣٠) — التحديث اتنفذ · sha256 `1c60d265f01c1f2536d030310801ee34e341d301cda5cf8b5647e442a0959c93` |
| 0064 | `0064_landing_pages_and_chain_runs_scope.sql` | `rollbacks/0064_landing_pages_and_chain_runs_scope.sql` | متحقق · اتشال جزء منه بعدها بقرار | سياسات `chain_runs_*` و`landing_pages_member_*` موجودة؛ `landing_pages_public_read` اللي أنشأها اتشال في `0065` · sha256 `6a04a83454b3502eb61bc9677e69937b9c3693a5e9c4c0d9edd616937e246ef4` |
| 0065 | `0065_landing_pages_no_anonymous_list.sql` | `rollbacks/0065_landing_pages_no_anonymous_list.sql` | متحقق | `landing_pages` عليها ٤ سياسات member بس، ومفيش سياسة anon — الدرۆب اتنفذ · sha256 `1f2056a095c2b6e89dae25569edf5336afa25dac311c3493c3dc44a36325f489` |
| 0066 | `0066_seed_shipping_for_new_workspaces.sql` | `rollbacks/0066_seed_shipping_for_new_workspaces.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 2 أوبجكت من الملف موجودين على الداتابيز (func:seed_shipping_rates · trigger:workspaces_seed_shipping) · sha256 `24f1da9f3db907b4c182e29b65021d7067d2bc8bb01bca59f8c7036332dd5644` |
| 0067 | `0067_waybill_and_tracking.sql` | `rollbacks/0067_waybill_and_tracking.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 7 أوبجكت من الملف موجودين على الداتابيز (column:landing_orders.waybill_at · column:landing_orders.waybill_no · index:landing_orders_waybill_unique …) · sha256 `3a1b789a92a1c3f329dd907a5903ea07df7b049f1e03da3e1ed2ad8bfebaadc2` |
| 0068 | `0068_team_invites.sql` | `rollbacks/0068_team_invites.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 10 أوبجكت من الملف موجودين على الداتابيز (column:memberships.team_role · func:accept_workspace_invite · func:workspace_members …) · sha256 `03d34f22b5915fb31aef45b4d9916c24d1c3f2e65231844786adce3262a7ed7b` |
| 0069 | `0069_invite_sets_organization.sql` | `rollbacks/0069_invite_sets_organization.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (func:accept_workspace_invite) · sha256 `3bb59dea3eb3194ad4aeebd41394a8b63c531ad80e97c489ae4f203564e5d8ff` |
| 0070 | `0070_stage_measurement.sql` | `rollbacks/0070_stage_measurement.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 5 أوبجكت من الملف موجودين على الداتابيز (column:run_stages.judge · column:run_stages.last_error · column:run_stages.tokens_in …) · sha256 `cb926fcb99a7efa9f623197d331a7f8e8d2187189c024940c172341de68883ef` |
| 0071 | `0071_new_order_event.sql` | `rollbacks/0071_new_order_event.sql` | متحقق | `notifications_event_check` فيه `new_order` و`notifications_channel_check` فيه `telegram` · sha256 `a2dcb71993dc21d85a8047686c2686cf7e70e95e50defa8c26f0581db6876918` |
| 0072 | `0072_stage_needs_user_transition.sql` | `rollbacks/0072_stage_needs_user_transition.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (func:guard_run_stage_transition) · sha256 `5516cf90585138abb589ec732849d2781c3f6c47a1c8449edec78ab848229602` |
| 0073 | `0073_run_totals_view.sql` | `rollbacks/0073_run_totals_view.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (func:guard_run_stage_transition) · sha256 `150b201308a1ea9e862470a87e8798f7d6bc1c1a6df6d1c8ddeeb8b26e8bdd6f` |
| 0074 | `0074_rejected_can_requeue.sql` | `rollbacks/0074_rejected_can_requeue.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (func:guard_run_stage_transition) · sha256 `331d11c59e9eccd00aa160be8826899252e1ec308f6122fdd9603aadb30f0c53` |
| 0075 | `0075_push_and_telegram.sql` | `rollbacks/0075_push_and_telegram.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 10 أوبجكت من الملف موجودين على الداتابيز (index:push_subscriptions_workspace_idx · policy:push_subscriptions.push_subscriptions_delete · policy:push_subscriptions.push_subscriptions_insert …) · sha256 `73c9c357df7bbc92205e2bdb2b22775c46ddce4a1b32be6c25d6e734ce2b63f6` |
| 0076 | `0076_store_products.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 6 أوبجكت من الملف موجودين على الداتابيز (index:store_products_workspace_external_idx · index:store_products_workspace_idx · policy:store_products.store_products_insert …) · sha256 `9c4cbdf511bbe8bd46a3dd7c26beee5d4418b8592866684e697aae963bb893d0` |
| 0077 | `0077_store_product_prices.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 2 أوبجكت من الملف موجودين على الداتابيز (column:store_products.displayed_price · column:store_products.sale_price) · sha256 `d2a68ed8ea46fae42b4185463f6c6c5b36a522fab4e8d16ffee1b12930b6c4ff` |
| 0078 | `0078_store_products_seed.sql` | — (مفيش) | متحقق | `store_products` فيه ٧ صفوف — البذرة اتكتبت · sha256 `768f31dbf436b42fe791b120379d3663b4b82ace2bbfe7dd91229cdcc0c2bf36` |
| 0079 | `0079_landing_media_video.sql` | — (مفيش) | متحقق | bucket `landing-media` بيسمح بـ`video/mp4` (وحد الحجم ٥٠ ميجا) · sha256 `5ed4d54413d2005654fe81eec29a4c82d0978e50f50dcd6c0f8610274eed549c` |
| 0080 | `0080_landing_brief_generations.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 3 أوبجكت من الملف موجودين على الداتابيز (index:landing_brief_generations_day_idx · policy:landing_brief_generations.landing_brief_generations_own · table:landing_brief_generations) · sha256 `9d8c97e50885cff51c4bd3b8b36f0b356d39f1f74cc18dd7e064c2cc42d26484` |
| 0081 | `0081_landing_media_list_own_folder.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (policy:objects.landing media read own folder) · sha256 `6bcdf8b942d4997407bf37ee0cbf6ad37a383d29b0fccd7dc495032c615ede48` |
| 0082 | `0082_orders_parity.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 18 أوبجكت من الملف موجودين على الداتابيز (column:landing_orders.campaign_name · column:landing_orders.campaign_source · column:landing_orders.first_seen_at …) · sha256 `b1bb9eabdd87c19fee934038c96104596287d7c8fba9ce276f35e10fae141118` |
| 0083 | `0083_blocked_phones.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 10 أوبجكت من الملف موجودين على الداتابيز (column:landing_orders.spam_at · column:landing_orders.spam_by · func:normalized_phone …) · sha256 `6d3e34c750b7f86d79c3e28138ed676105580a22631d503b1e3368b5f4e5e907` |
| 0084 | `0084_orders_search_by_number.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (func:orders_page) · sha256 `1b3c8e52d35814975480a25ce06da9e70d959898cc7adae17f59f809e1186ad4` |
| 0085 | `0085_orders_search_short_number.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (func:orders_page) · sha256 `a5e795c6dc41d9cb16324308178252912fe66115bb6e39c96693c46cbf959f45` |
| 0086 | `0086_orders_sort_direction.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (func:orders_page) · sha256 `767eedfd87043c3ae7737d82817209ce8218c0a2279071b16cd74b2ce1d10034` |
| 0087 | `0087_orders_filters.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 1 أوبجكت من الملف موجودين على الداتابيز (func:orders_page) · sha256 `4c070b41097fd1d1992abf601004b99a6b172c872ab58949aff181c12ef0a61d` |
| 0088 | `0088_brand_brain_messaging_deliverables.sql` | — (مفيش) | متحقق | `brand_brain_field_defs` فيه ٣ حقول messaging: `tagline` · `cta_library` · `faq` · sha256 `ce94a151c37f77f96ae0b3338a4a0411177d193c5c7539b8e6a484cdb50ab743` |
| 0089 | `0089_audit_insert_by_member.sql` | — (مفيش) | متحقق · مطبّق ٢٠٢٦-١٢-٣٠ ١١:٠٠ | الفحص قبل التطبيق: السياسة كانت غايبة. بعد التطبيق: `audit_insert_member` موجودة (PERMISSIVE · INSERT · with check `is_workspace_member(workspace_id)`) · الدليل الحقيقي: صف تدقيق `id=256` (`audit.policy_check`) اتكتب **بمفتاح العضو نفسه** (JWT المالك `35eb5710…`) من المتصفح عبر REST ورجع 201، والقيمة موجودة في الجدول · ملاحظة: `actor_id` رجع NULL لأن مفيش default ليه — يتسجل كدين · sha256 `73c2db26cbdd8e44bba3ab68d645dd44a0f95376dbb20c9ed704544e9e61c3e3` |
| 0090 | `0090_stage_calls_rejected_outcome.sql` | — (مفيش) | متحقق | قيد `stage_calls_outcome_check` فيه `rejected` · sha256 `31f395922ca88af80c7053491227fe71fb62f932c764aae5f6daaa729291c79b` |
| 0091 | `0091_stage_output_versions.sql` | — (مفيش) | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 4 أوبجكت من الملف موجودين على الداتابيز (index:stage_output_versions_project_idx · index:stage_output_versions_run_idx · policy:stage_output_versions.sov_all …) · sha256 `da34df69425cb75622cbc1dadb205c562698c14cc7e0f9e5bb0263902ab5e695` |
| 0092 | `0092_coupons.sql` | `rollbacks/0092_coupons.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 12 أوبجكت من الملف موجودين على الداتابيز (index:coupon_redemptions_coupon_idx · index:coupon_redemptions_phone_idx · index:coupon_redemptions_workspace_idx …) · sha256 `aa2e7e46df391f8daecb88a1502525b88b7458d2ded7e79de004c925e72c6723` |
| 0093 | `0093_product_variants.sql` | `rollbacks/0093_product_variants.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 6 أوبجكت من الملف موجودين على الداتابيز (index:store_variants_product_idx · index:store_variants_workspace_idx · policy:store_variants.store_variants_insert …) · sha256 `f436496c5e91df1b0147a2c54e163746fcc857e237b90ac60ef01efbc2990c71` |
| 0094 | `0094_landing_page_versions.sql` | `rollbacks/0094_landing_page_versions.sql` | متحقق · فحص ٢٠٢٦-١٢-٣٠ ١٠:٥٦ | 6 أوبجكت من الملف موجودين على الداتابيز (func:record_landing_page_version · index:landing_page_versions_page_idx · index:landing_page_versions_workspace_idx …) · sha256 `6fcdd7f336bae0573b7fbd248c92f52b6799f22a084032430b4c186a3988cb4b` |

### دين مسجّل (مش دلوقتي)

- **٥ ميجريشنات من غير رولباك:** `0060` · `0078` · `0079` · `0088` · `0089`. أي واحدة فيهم لو احتاجت ترجع، الرجوع هيتكتب وقتها من الملف نفسه — مسجّل هنا كدين مش كشغل خلص.
- **`audit_log` مش بيتقرا من المتصفح** (`Prefer: return=representation` بيرجع 42501) — القراءة بتمر على السيرفر. مش عيب، بس أي شاشة تدقيق جديدة لازم تعرفها.

| 0096 | `0096_audit_actor_default.sql` | `rollbacks/0096_audit_actor_default.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٣٠ ١١:١٢ | الفحص بعد التطبيق: `audit_log.actor_id` عمود `column_default = auth.uid()` · الدليل الحقيقي: صف `id=257` (`audit.actor_default_check`) اتكتب بمفتاح العضو من المتصفح ورجع 201، و`actor_id` فيه **`35eb5710-4844-4982-8664-c62c3f969407`** (المالك) — والصف اللي قبله (`id=256`، قبل الميجريشن) لسه `NULL`، فده فرق قبل/بعد على نفس الجدول · sha256 `681b07f8bbf6a20b5c5daa1a3edda6236e39f75a35f55fe75ad91c52f2e96e00` |

| 0097 | `0097_store_collections.sql` | `rollbacks/0097_store_collections.sql` | متحقق · مطبّق ٢٠٢٦-١٢-٣٠ ١١:٤٨ | `store_products.collection` موجود (text · nullable) · الفحص بعد التطبيق: `products` ٧ · `in_collection` ٠ (مفيش صف اتغيّر) · sha256 `49159d0c77b4370ba0f56055708a286c7e00af257617710824bdcd5585bada52` |

> **التالي:** أول رقم حر بعد `0097` هو **`0098`**.
