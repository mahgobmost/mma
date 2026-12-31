-- 0192 — an account can close itself, and closing it means the login goes too.
--
-- The screen's promise, word for word: «حسابك وبيانات الدخول بتتقفل نهائيًا. أوردراتك وفواتيرك بتفضل محفوظة
-- لأغراض المحاسبة، ومعاها اسم العميل ورقمه وعنوانه. مساحاتك بتتقفل، وأي حد مدعو فيها بيتشال.»
--
-- Three things follow from that and each is a decision:
--   * The record stays. Orders and invoices are accounting rows; the account closing must not delete them,
--     so nothing here touches `landing_orders`, `store_returns` or any money table.
--   * The login goes. A closed account whose `auth.users` row still works is theatre: the refresh token keeps
--     minting access tokens. So the row is soft-deleted and banned, and the sessions and refresh tokens are
--     dropped now rather than at the next expiry.
--   * No service key. This is a `security definer` function, owned by the migration runner, so the app never
--     holds a key that can touch `auth` — the same rule `lib/security/posture.ts` records for the export job.
--
-- The limit is real and is not hidden: an access token already issued stays valid until it expires (GoTrue's
-- default is an hour) because it is checked by signature, not by reading a row. `public.account_closure` is
-- what the app reads to refuse a request before then.
begin;

create table if not exists public.account_closure (
  user_id uuid primary key references auth.users(id) on delete cascade,
  closed_at timestamptz not null default now()
);

alter table public.account_closure enable row level security;

-- A person reads their own closure and nobody reads anyone else's. The app only ever asks «is this closed».
drop policy if exists account_closure_own on public.account_closure;
create policy account_closure_own on public.account_closure
  for select using (user_id = auth.uid());

revoke all on public.account_closure from anon;
grant select on public.account_closure to authenticated;

/**
 * The signed-in person's own sessions: when each was last used, and from what.
 *
 * `auth.sessions` is GoTrue's schema and PostgREST does not expose it, so a screen that wants to show
 * «الأجهزة اللي داخلة» asks this function instead of being handed a key that can read the table.
 */
create or replace function public.my_sessions()
returns table (session_id uuid, started_at timestamptz, last_seen_at timestamptz, user_agent text, ip text)
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $fn$
  select s.id, s.created_at, s.updated_at, s.user_agent::text, s.ip::text
    from auth.sessions s
   where s.user_id = auth.uid()
   order by s.updated_at desc nulls last
   limit 50;
$fn$;

revoke all on function public.my_sessions() from public, anon;
grant execute on function public.my_sessions() to authenticated;

comment on function public.my_sessions() is
  'جلسات اللي داخل بس — من auth.sessions، ومن غير أي مفتاح خدمة في التطبيق.';

/**
 * Close the signed-in person's account.
 *
 * Ordered so that every step can be read back: the closure row is written first, so a second call is refused
 * instead of silently doing half the work again; the workspaces close; the memberships and the invited
 * members go; the sessions and refresh tokens are dropped; the login row is banned and soft-deleted last.
 */
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  v_spaces uuid[];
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

  -- The login goes now, not at the next expiry: a live refresh token keeps minting access tokens.
  delete from auth.sessions where user_id = v_uid;
  delete from auth.refresh_tokens where user_id = v_uid::text;

  update auth.users
     set deleted_at = now(),
         banned_until = 'infinity',
         updated_at = now()
   where id = v_uid;
end;
$fn$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

comment on function public.delete_my_account() is
  'يقفل الحساب: البروفايل والدخول، والمساحات والمدعوين — والأوردرات والفواتير بتفضل.';

notify pgrst, 'reload schema';

commit;
