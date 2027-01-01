-- 0234 (repo 0193) — a call that was paid for leaves a number behind.
-- Applied to live 2027-01-01 00:08 EET. Superseded in body by 0235 (two holes); this file is kept as the record.
begin;
create or replace function public.record_model_usage(
  p_organization_id uuid, p_workspace_id uuid, p_run_id uuid, p_model text,
  p_tokens_in int, p_tokens_out int, p_cost_usd numeric)
returns void language plpgsql security definer set search_path = public
as $$
declare spent bigint;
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
    set tokens_used = public.organization_usage.tokens_used + excluded.tokens_used, updated_at = now();
  if p_run_id is not null and p_cost_usd is not null then
    update public.runs set cost_usd = coalesce(cost_usd, 0) + p_cost_usd
     where id = p_run_id and workspace_id = p_workspace_id;
  end if;
end;
$$;
revoke all on function public.record_model_usage(uuid, uuid, uuid, text, int, int, numeric) from public;
grant execute on function public.record_model_usage(uuid, uuid, uuid, text, int, int, numeric) to authenticated;
commit;
