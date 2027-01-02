# Migrations

Every schema change ships as a migration pair, but the two halves live in different folders:

- `supabase/migrations/NNNN_name.sql` — forward migrations only.
- `supabase/rollbacks/NNNN_name_rollback.sql` — rollbacks.

A rollback never goes in `supabase/migrations/`: anything in that folder is executed
blindly by a migration runner, so a `drop function` sitting next to its `create` would
undo the migration the moment it ran.

| # | File | Applies | Rollback |
|---|---|---|---|
| 0001 | `0001_init.sql` | tenancy (workspaces, memberships), settings, clients, projects, project_files, brand_brain_fields, append-only brand_brain_versions, brand_brain_conflicts, approvals, audit_log; signup trigger; `bb_write()` write path with tag-promotion gate; RLS on every table | `0001_init_rollback.sql` |

Rules enforced in the schema, not in prompts:
- `brand_brain_versions` and `audit_log` are append-only (triggers raise on update/delete).
- Every Brand Brain write goes through `bb_write()`: new version row + diff + reason + author, never an in-place edit.
- Promoting `INFERENCE`/`ASSUMPTION` to `FACT` raises `tag_promotion_requires_approval` unless an approved `approvals` row exists for that field.
- All tenant tables carry `created_at`, `updated_at`, `version`, `created_by`, `deleted_at` (soft delete) and RLS via `is_workspace_member()`.
- Thresholds (QA pass, max rounds, decision confidence, completeness target) live in `settings`, never in code.

| 0002 | `0002_enterprise.sql` | organizations · org_members · roles · permissions · role_permissions · feature_flags · organization_flags · brand_brain_sections · brand_brain_field_defs; `organization_id` on every tenant table (backfilled); `has_permission()`; new signup trigger (org + workspace); `bb_write()` with org scope | reverse order drops |
| 0003 | `0003_brand_brain_seed.sql` | 11 sections + 68 field definitions, generated from `lib/brand-brain/catalog.ts` by `scripts/gen-seed.mjs` | `truncate brand_brain_field_defs, brand_brain_sections` |
| 0004 | `0004_grants.sql` | table/sequence/function privileges for `authenticated`, `anon`, `service_role` + default privileges. Without grants an RLS policy never fires: the role cannot reach the table | `revoke` statements |
| 0005 | `0005_tenant_defaults.sql` | `set_tenant_columns()` trigger fills `workspace_id`, `organization_id`, `created_by` from the caller's membership, so a row can never land in another tenant | drop triggers + function |
| 0006 | `0006_write_guards.sql` | server-side truth rules in `bb_write()`: `fact_requires_source`, `value_required`, `missing_must_be_empty` | re-apply 0002 version of `bb_write()` |

## Verified against the live project (2026-12-22)

Applied to `ngxfuixevxvzkibikhub` and exercised with two real accounts:
- signup trigger created organization + workspace + owner membership;
- client and project created through RLS;
- `bb_write` FACT stored as version 1; INFERENCE stored as version 2;
- promoting INFERENCE → FACT rejected: `tag_promotion_requires_approval`;
- FACT with an empty source rejected: `fact_requires_source`;
- second account saw 0 rows of the first account's data and its write was rejected `not_authorized`.

| 0007 | `0007_settings_tenant.sql` | `settings` gets the tenant trigger so a save fills `workspace_id`/`organization_id` instead of failing | drop trigger |
| 0008 | `0008_agents_runs.sql` | `agent_definitions` · `agent_versions` (21-field agent contract, one active version per agent) · `runs` · `run_stages` · `stage_outputs`; DB-enforced run and stage state machines; finishing a stage marks later finished stages `stale` | `0008_agents_runs_rollback.sql` |
| 0009 | `0009_agents_seed.sql` | generated from `docs/specs/roster-23.md` by `scripts/gen-agents-seed.mjs` — the 16 agents the roster text defines (numbered 8–23), contract fields left NULL where the source says nothing | `truncate agent_versions, agent_definitions` |
| 0010 | `0010_agents_seed_12.sql` | alternative roster: the 12 agents from the user's own spec. **Apply exactly one of 0009 or 0010**, never both, until the user settles which roster is authoritative | `truncate agent_versions, agent_definitions` |

| 0028 | `0028_stage_output_text.sql` | `stage_outputs` gets `reasoning text` and `recommendations jsonb`, both nullable and unbackfilled: a finished stage now keeps its analysis and its recommendations, so the report prints the whole stage and the distribution lines (with their `[قناة: …]`/`[رحلة: …]` tags) reach the database at all | `0028_stage_output_text.sql` |

## Production names (2026-12-31)

The migrations applied to production on 2026-12-31 carry these numbers, and the files here carry the
same ones:

| # | What it does |
| --- | --- |
| `0153_product_upsells` | `store_upsells`: the merchant's own "buy this, add that" links |
| `0154_order_items_and_stock` | `landing_order_items` + `stock_take` + the item triggers |
| `0155_perm_cleanup` | permission cleanup |
| `0156_store_upsells_not_public` | the public read on `store_upsells` is closed |
| `0157_membership_update` | `mem_update` policy + `guard_membership_update` trigger |
| `0158_membership_touch` | `touch_membership_row` |

## Function migrations (2026-12-31)

| # | What it does | Status |
| --- | --- | --- |
| `0159` | `purchase_order_receive`: the restock movement names `product_id` | ❌ withdrew (built on a stale copy) |
| `0163` | `purchase_order_receive`: `product_id` in the variant branch too — the merged body from `pg_get_functiondef` | ✅ applied to the database (2026-12-31) |
| `0164` | nine functions re-stated from their live definitions (`notify_new_order`, `accept_workspace_invite`, `order_stock_apply`, `order_stock_reverse`, `order_items_stock_reverse`, `guard_run_transition`, `store_shipping_rates`, `landing_orders_set_no`, `is_workspace_owner`, `landing_page_belongs`) so the repo matches the database | ✅ body from `pg_get_functiondef` |
| `0168` | `notifications.title` ≤ 200 and `body` ≤ 500, as `NOT VALID` checks: the rule applies to new rows and does not rewrite old ones | ✅ body from the database agent |
| `0169` | `landing_orders.discount` and `coupon_code`: the discount stops living inside the `bundle` text | ✅ body from the database agent |

> The 0159 file was removed because it was written against an old copy of `purchase_order_receive`: it
> would have dropped `app.stock_ledger`, the `for update` on the purchase order,
> `order by coalesce(variant_id, product_id)` and `purchase_line_has_no_product`. What is applied is
> 0163 — the live function's own text, not a copy typed by hand. Its rollback
> (`supabase/rollbacks/0163_purchase_restock_product_id_rollback.sql`) came from the database agent as
> the definition that was live before the change.

### Rollbacks that are not verified

These four restore a copy of something the database has changed since. They describe what happened; they
are not something to run.

| Rollback | Why it is not verified |
| --- | --- |
| `0069_invite_sets_organization.sql` | restores the 0068 function, which omits `organization_id` — running it reintroduces the not-null failure on acceptance |
| `0072_stage_needs_user_transition.sql` | restores the 0008 transition guard from the repo, not the one running |
| `0073_run_totals_view.sql` | drops `run_totals` and takes an edge out of the guard, on a copy written at the time |
| `0074_rejected_can_requeue.sql` | restores the 0073 guard from the repo, not the one running |

`supabase/rollbacks/destructive/` holds the rollbacks that drop a table with real rows in it, and
`scripts/rollback-guard.mjs` (run by `npm run check`) fails if one of them loses its warning line or if
the guard is asked to run one without an explicit confirmation.

### Where the repo is behind the database

These functions are defined more than once in `supabase/migrations`, and the live definition is newer
than every file. **Do not apply a repo copy of them.** The list, with what applying the old copy would
cost:

| Function | If the repo's copy were applied |
| --- | --- |
| `accept_workspace_invite` | it breaks — it still writes `team_role`, dropped in `0125` |
| `notify_new_order` | a hole: the old copy takes `p_title`/`p_body` from the caller, so the notification text comes from outside |
| `order_stock_apply` · `order_stock_reverse` · `order_items_stock_reverse` | duplicate `adjustment` movements and deadlocks |
| `guard_run_transition` | pending runs close the wrong way |
| `store_shipping_rates` | an empty link is priced as a store |
| `landing_orders_set_no` | duplicate order numbers under concurrency |
| `is_workspace_owner` · `landing_page_belongs` | cosmetic (schema qualifier only) |

Every other function defined more than once in this folder — `orders_page`, `set_tenant_columns`,
`guard_run_stage_transition`, `bb_write`, `handle_new_user`, `workspace_members`,
`store_return_set_status`, `purchase_order_receive`, `plugins_seed_builtin` — is **not verified**
against the live one either. Treat them as risk areas until the comparison lands.

## A migration that redefines a function starts from the database

`create or replace function` writes the **whole** body, so a migration built on the copy in this folder
silently drops every guard the live function has gained since that copy was written. `0159` was written
that way and was withdrawn before it applied: the live `purchase_order_receive` carries four guards the
repo copy does not (`app.stock_ledger` on, `for update` on the purchase order, the deadlock-free
`order by coalesce(variant_id, product_id)`, and `purchase_line_has_no_product`), and applying it would
have removed all four.

The rule, and the order it implies: **apply, then dump, then commit.** A function is changed in the
database first, `pg_get_functiondef('public.<name>(<args>)'::regproc)` is taken afterwards, and that
text becomes the migration file — so the file describes what is live instead of what someone hoped to
write. A rollback follows the same rule: it restores the definition that was live, never the one in this
folder.

## Reserved numbers

`0113` and `0136`–`0152` are **reserved**: those files exist so the numbering stays continuous (the
invariant test fails on a gap), and they apply nothing. The work that used to sit at
`0113`/`0136`/`0137` was applied to production as `0153`/`0154`/`0156`, and keeping both copies would
apply the same change twice under two names.

## 2027-01-02 — السلة المتروكة (بلا رقم: الباني بيخصصه)

| الملف | بيعمل إيه | Rollback |
|---|---|---|
| `cart_checkout_started.sql` | `store_carts.checkout_started_at` (أول لحظة وصلت فيها العميلة لخطوة البيانات) + دالة `cart_checkout_started(p_token, p_workspace, p_store)` — security definer، مقيّدة بالمتجر المنشور والمساحة، وبتحتفظ بأول وقت بـ`coalesce` | `cart_checkout_started.rollback.sql` |

ليه دالة جديدة مش بارامتر زيادة على `cart_update`: زيادة بارامتر بـ`default` بتعمل نسخة تانية من الدالة
بنفس الاسم، ونداء الستة بارامترات بيبقى غامض (`function is not unique`). الستورفرنت القديم لسه بينادي
`cart_update` بستة، فالدالة الجديدة بتضيف الحقيقة من غير ما تلمس العقد القديم.

الملفان في نفس الدفعة، والرقم بيتحط وقت التطبيق.

## المصادقة الثانية (TOTP) — `0382`

الرقم `0382` **محجوز بالاسم** في `supabase/migrations/BASELINE.md` لبند المصادقة الثانية، والملف نزل
بنفس الرقم فالفجوة اتقفلت.

| # | File | Applies | Rollback |
|---|---|---|---|
| 0382 | `0382_user_mfa_totp.sql` | `user_mfa` (سر TOTP مشفّر + `last_used_step` + عدّاد فشل وقفل) · `mfa_backup_codes` (بصمات، استهلاك مرة واحدة) · `mfa_sessions` (الجلسات اللي عدّت التحقق) · `mfa_state` · `mfa_begin` · `mfa_secret` · `mfa_confirm` · `mfa_accept_step` · `mfa_fail` · `mfa_set_backup_codes` · `mfa_use_backup_code` · `mfa_mark_session` · `mfa_gate` · `mfa_disable` | `rollbacks/destructive/0382_user_mfa_totp_rollback.sql` |

- **إضافي بالكامل:** مفيش `drop` لكائن موجود، مفيش `update`/`delete` على داتا، مفيش بذر.
- **الكود بيشتغل قبله:** `mfa_state` لو مش موجودة بترجع خطأ، والراوت بيعتبرها «مفيش مصادقة تانية»
  والنظام بيكمل زي الأول. يعني النشر قبل التطبيق آمن، والرجوع كمان.
- **مفيش وصول مباشر:** الجداول التلاتة RLS مفعّلة عليها بلا أي سياسة، والصلاحيات مسحوبة من
  `anon` و`authenticated`. كل قراية وكتابة بتمر من الدوال، وهي اللي بتحصر الصفوف على `auth.uid()`.
- **الرولباك مدمّر بقصد** (بيشيل أسرار TOTP) فمكانه `rollbacks/destructive/` وبلا `begin`/`commit`.
