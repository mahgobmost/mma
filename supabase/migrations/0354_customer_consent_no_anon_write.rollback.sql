
create policy customer_consent_insert on public.customer_consent for insert to anon, authenticated
  with check (workspace_id is not null);

comment on table public.customer_consent is null;

