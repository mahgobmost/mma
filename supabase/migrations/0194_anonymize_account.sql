-- 0194 — a closed account is anonymised, not only banned.
--
-- `0192` closed the login and kept the row, and the row still carried the person: their address in
-- `auth.users.email`, their identity rows, their name on the workspace and the organization. A closed account
-- that still says who it was is not closed, and the address stays taken — the person cannot sign up again
-- with their own email.
--
-- What changes, and what deliberately does not:
--   * The email becomes `closed+<user_id>@invalid.local`. The row keeps its id, so every order that names it
--     still resolves, and the real address is released.
--   * The password hash is emptied, and so is the pending-change address. An empty hash compares against
--     nothing.
--   * `auth.identities` loses its rows for this user — each one carries the old address.
--   * The workspace and the organization are renamed to `workspace-closed-<id>` / `org-closed-<id>` — the
--     form the applied `0237` uses, and the one a fixed check can look for. The rows stay: an invoice that
--     names a shop must keep naming the shop it was billed by, and the merchant's own name is not on them.
--   * The row and `account_closure` stay. Orders, invoices, the customer's name, phone and address stay:
--     they are accounting records, and the closing screen says so.
--
-- Rollback: supabase/migrations/0194_anonymize_account.rollback.sql (restores the function; an anonymised
-- address cannot be restored, because it is gone).

begin;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  v_spaces uuid[];
  v_dead_email text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if exists (select 1 from public.account_closure c where c.user_id = v_uid) then
    raise exception 'already_closed' using errcode = 'P0001';
  end if;

  insert into public.account_closure (user_id) values (v_uid);

  select coalesce(array_agg(w.id), '{}') into v_spaces
    from public.workspaces w
   where w.owner_id = v_uid and w.deleted_at is null;

  -- «مساحاتك بتتقفل»: the shops close, and the rows they hold stay where they are.
  update public.workspaces set deleted_at = now(), updated_at = now()
   where id = any(v_spaces);

  -- «أي حد مدعو فيها بيتشال»: everyone else loses the space, before the owner loses their own row.
  update public.memberships set deleted_at = now(), updated_at = now()
   where workspace_id = any(v_spaces) and user_id <> v_uid and deleted_at is null;

  update public.org_members set deleted_at = now(), updated_at = now()
   where deleted_at is null
     and (user_id = v_uid
          or organization_id in (select w.organization_id from public.workspaces w where w.id = any(v_spaces) and w.organization_id is not null));

  update public.memberships set deleted_at = now(), updated_at = now()
   where user_id = v_uid and deleted_at is null;

  -- The names on the closed spaces, in the form the applied migration uses. The rows stay (an invoice that names a shop must keep naming the shop it
  -- was billed by), but the person's own name and address stop being on them: a closed account that leaves
  -- «شركة محمد» on a public storefront has not closed anything.
  update public.workspaces
     set name = 'workspace-closed-' || left(id::text, 8), updated_at = now()
   where id = any(v_spaces);

  update public.organizations
     set name = 'org-closed-' || left(id::text, 8), updated_at = now()
   where id in (select w.organization_id from public.workspaces w where w.id = any(v_spaces) and w.organization_id is not null);

  -- The login goes now, not at the next expiry: a live refresh token keeps minting access tokens.
  delete from auth.sessions where user_id = v_uid;
  delete from auth.refresh_tokens where user_id = v_uid::text;

  -- The address becomes dead, and that is the point: the row keeps its id so every order that names it still
  -- resolves, and the address is released so the same person can sign up again with it.
  v_dead_email := 'closed+' || v_uid::text || '@invalid.local';

  update auth.users
     set email = v_dead_email,
         -- No password, and no second address waiting to become one: an emptied hash cannot be compared
         -- against anything, which is what «the password is gone» means in this schema.
         encrypted_password = '',
         email_change = '',
         phone = null,
         phone_change = '',
         raw_user_meta_data = '{}'::jsonb,
         deleted_at = now(),
         banned_until = '2999-01-01T00:00:00Z',
         updated_at = now()
   where id = v_uid;

  -- GoTrue keeps one identity row per provider; each of them carries the address that was just replaced.
  delete from auth.identities where user_id = v_uid;
end;
$fn$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

comment on function public.delete_my_account() is
  'يقفل الحساب ويعمّي هويته: إيميل ميت، هاش فاضي، identities نضيفة، اسم المساحة والمؤسسة مُعمّى — والأوردرات والفواتير بتفضل.';

notify pgrst, 'reload schema';

commit;
