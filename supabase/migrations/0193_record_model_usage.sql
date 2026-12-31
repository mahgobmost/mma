-- 0193 — a call that was paid for leaves a number behind.
--
-- Three counters were dead at once: `organization_usage.tokens_used` was 0 in all nineteen rows with nothing
-- incrementing it, `runs.cost_usd` was 0.0000 on every run while `stage_calls` held the tokens, and
-- `prompt_runs` had one row in its whole history. The ceiling therefore read «nothing spent» for ever, and
-- the gate that asks it could never refuse.
--
-- One function records what a call cost. The price arithmetic stays in the application (`lib/ai/prices.ts`),
-- because a price list in SQL is a second copy of a number that changes: this function only adds up.
--
-- Rollback: supabase/migrations/0193_record_model_usage.rollback.sql

begin;

/**
 * Adds one call to the month's spend, and to its run when the call belongs to one.
 *
 * `p_cost_usd` is nullable on purpose: an unknown price is recorded as nothing rather than as zero, so the
 * ledger never claims a free call it cannot prove. `tokens_used` moves by the tokens even then — the tokens
 * are known, the price is what is missing.
 */
create or replace function public.record_model_usage(
  p_organization_id uuid,
  p_workspace_id uuid,
  p_run_id uuid,
  p_model text,
  p_tokens_in int,
  p_tokens_out int,
  p_cost_usd numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  spent bigint;
begin
  if p_organization_id is null then
    raise exception 'record_model_usage: organization is required' using errcode = '22023';
  end if;
  if not public.is_org_member(p_organization_id) then
    raise exception 'record_model_usage: not a member of this organization' using errcode = '42501';
  end if;

  spent := greatest(coalesce(p_tokens_in, 0), 0)::bigint + greatest(coalesce(p_tokens_out, 0), 0)::bigint;

  insert into public.organization_usage (organization_id, tokens_used, updated_at)
  values (p_organization_id, spent, now())
  on conflict (organization_id) do update
    set tokens_used = public.organization_usage.tokens_used + excluded.tokens_used,
        updated_at = now();

  if p_run_id is not null and p_cost_usd is not null then
    update public.runs
       set cost_usd = coalesce(cost_usd, 0) + p_cost_usd
     where id = p_run_id
       and workspace_id = p_workspace_id;
  end if;
end;
$$;

revoke all on function public.record_model_usage(uuid, uuid, uuid, text, int, int, numeric) from public;
grant execute on function public.record_model_usage(uuid, uuid, uuid, text, int, int, numeric) to authenticated;

commit;
