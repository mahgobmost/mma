# Migrations

Every schema change ships as a migration pair: `supabase/migrations/NNNN_name.sql` and `NNNN_name_rollback.sql`.
Nothing is applied by hand in the dashboard: the same file that runs here is the one committed.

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
