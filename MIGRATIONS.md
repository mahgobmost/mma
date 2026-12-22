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
