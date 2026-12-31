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

## Not yet applied

| # | What it does | Rollback |
| --- | --- | --- |
| `0159_purchase_restock_product_id` | `purchase_order_receive` writes `product_id` on the restock movement of a product with no options, so a per-product history can explain the pieces | `supabase/rollbacks/0159_purchase_restock_product_id_rollback.sql` |

## Reserved numbers

`0113` and `0136`–`0152` are **reserved**: those files exist so the numbering stays continuous (the
invariant test fails on a gap), and they apply nothing. The work that used to sit at
`0113`/`0136`/`0137` was applied to production as `0153`/`0154`/`0156`, and keeping both copies would
apply the same change twice under two names.
