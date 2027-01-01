-- rollback of 0242: the same INSERT policies back to PUBLIC
begin;
alter policy ap_write                 on public.approvals             to public;
alter policy benchmark_cases_write    on public.benchmark_cases       to public;
alter policy benchmark_runs_write     on public.benchmark_runs        to public;
alter policy bbp_insert               on public.brand_brain_proposals to public;
alter policy ceo_memory_write         on public.ceo_memory            to public;
alter policy jobs_write               on public.jobs                  to public;
alter policy playbooks_write          on public.playbooks             to public;
alter policy prompt_runs_write        on public.prompt_runs           to public;
alter policy push_subscriptions_insert on public.push_subscriptions   to public;
alter policy schedules_write          on public.schedules             to public;
alter policy sc_insert                on public.stage_calls           to public;
alter policy telegram_bindings_write  on public.telegram_bindings     to public;
notify pgrst, 'reload schema';
commit;
