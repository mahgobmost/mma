-- 0242 — INSERT policies stop being addressed to PUBLIC.
--
-- Correction to my own earlier report: these policies DO carry a `with check` (is_workspace_editor, and for
-- push_subscriptions a user + member check). What was wrong is the role they are attached to: `public`,
-- which includes `anon`. Today `anon` holds no INSERT grant on any of these tables, so nothing was reachable —
-- but a policy addressed to everyone is a trap for the next `grant`.
--
-- `alter policy … to authenticated` keeps every working path: `authenticated` still matches, and `service_role`
-- bypasses RLS entirely, so server routes are unaffected.
--
-- Rollback: /downloads/0242_insert_policies_not_public_rollback.sql

begin;

alter policy ap_write                 on public.approvals             to authenticated;
alter policy benchmark_cases_write    on public.benchmark_cases       to authenticated;
alter policy benchmark_runs_write     on public.benchmark_runs        to authenticated;
alter policy bbp_insert               on public.brand_brain_proposals to authenticated;
alter policy ceo_memory_write         on public.ceo_memory            to authenticated;
alter policy jobs_write               on public.jobs                  to authenticated;
alter policy playbooks_write          on public.playbooks             to authenticated;
alter policy prompt_runs_write        on public.prompt_runs           to authenticated;
alter policy push_subscriptions_insert on public.push_subscriptions   to authenticated;
alter policy schedules_write          on public.schedules             to authenticated;
alter policy sc_insert                on public.stage_calls           to authenticated;
alter policy telegram_bindings_write  on public.telegram_bindings     to authenticated;

notify pgrst, 'reload schema';

commit;
