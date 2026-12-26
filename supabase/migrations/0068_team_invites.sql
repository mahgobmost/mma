-- Two roles a merchant can hand out, and a way to hand one out.
--
-- Until now a workspace had exactly the people who signed up for it: `memberships` had a role column
-- but nothing in the product could add a row to it. A COD desk is not one person — the owner buys the
-- traffic, and someone else moves orders from «جديد» to «اتشحن» all day.
--
-- What this adds, in order:
--   1. `memberships.team_role` — the label the desk uses: `manager` (مدير) or `updater` (أوبريدر).
--      The existing `member_role` enum stays the permission key (a manager is an editor, an updater is
--      a viewer), so every guard already in the database keeps working unchanged and a new role cannot
--      quietly gain a permission it was never given;
--   2. `workspace_invites` — one row per invitation, with the email it was sent to, the role it grants,
--      a token, and an expiry. Nothing is granted until the invited person accepts;
--   3. `accept_workspace_invite(token)` — the only path that creates a membership from an invite. It
--      refuses an expired, revoked or already-used invite, and it refuses a caller whose email is not
--      the invited one: a forwarded link is not an invitation;
--   4. no rows are rewritten. Nobody becomes a member of anything by this migration.
begin;

alter table memberships add column if not exists team_role text;
alter table memberships drop constraint if exists memberships_team_role_check;
alter table memberships add constraint memberships_team_role_check
  check (team_role is null or team_role in ('manager', 'updater'));

create table if not exists workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  email text not null,
  team_role text not null check (team_role in ('manager', 'updater')),
  role member_role not null default 'viewer',
  token uuid not null default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid references auth.users(id) on delete set null,
  accepted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  expires_at timestamptz not null default now() + interval '7 days'
);

create unique index if not exists workspace_invites_token_idx on workspace_invites (token);
create index if not exists workspace_invites_workspace_idx on workspace_invites (workspace_id, status, created_at desc);
-- One open invitation per address per workspace: two live links for one person is a question with two
-- answers, and whichever one they click first would decide the role.
create unique index if not exists workspace_invites_one_pending
  on workspace_invites (workspace_id, lower(email))
  where status = 'pending';

alter table workspace_invites enable row level security;

drop policy if exists workspace_invites_read on workspace_invites;
create policy workspace_invites_read on workspace_invites for select to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = workspace_invites.workspace_id
        and m.user_id = auth.uid()
        and m.deleted_at is null
    )
  );

drop policy if exists workspace_invites_write on workspace_invites;
create policy workspace_invites_write on workspace_invites for insert to authenticated
  with check (
    exists (
      select 1 from memberships m
      where m.workspace_id = workspace_invites.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'editor')
        and m.deleted_at is null
    )
  );

drop policy if exists workspace_invites_revoke on workspace_invites;
create policy workspace_invites_revoke on workspace_invites for update to authenticated
  using (
    exists (
      select 1 from memberships m
      where m.workspace_id = workspace_invites.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'editor')
        and m.deleted_at is null
    )
  )
  with check (
    exists (
      select 1 from memberships m
      where m.workspace_id = workspace_invites.workspace_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'editor')
        and m.deleted_at is null
    )
  );

create or replace function accept_workspace_invite(p_token uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_invite workspace_invites;
  v_email text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;

  select * into v_invite from workspace_invites where token = p_token for update;
  if v_invite.id is null then raise exception 'invite_not_found'; end if;
  if v_invite.status = 'accepted' then raise exception 'invite_already_used'; end if;
  if v_invite.status = 'revoked' then raise exception 'invite_revoked'; end if;
  if v_invite.expires_at < now() then raise exception 'invite_expired'; end if;

  select email into v_email from auth.users where id = auth.uid();
  if v_email is null or lower(v_email) <> lower(v_invite.email) then
    raise exception 'invite_email_mismatch';
  end if;

  insert into memberships (workspace_id, user_id, role, team_role, created_by)
  values (v_invite.workspace_id, auth.uid(), v_invite.role, v_invite.team_role, auth.uid())
  on conflict (workspace_id, user_id) do update
    set deleted_at = null,
        role = excluded.role,
        team_role = excluded.team_role,
        updated_at = now();

  update workspace_invites
  set status = 'accepted', accepted_by = auth.uid(), accepted_at = now()
  where id = v_invite.id;

  return v_invite.workspace_id;
end $$;

-- Who is in this workspace, with the address each person signed up with. The membership row holds a
-- user id, which is not something a merchant can read; an invite list that shows «عضو 8f2c» is a list
-- nobody can act on. Security definer so it can read `auth.users`, and it refuses a caller who is not
-- a member of the workspace it was asked about.
create or replace function workspace_members(p_workspace uuid)
returns table (user_id uuid, email text, role member_role, team_role text, joined_at timestamptz)
language sql security definer set search_path = public as $$
  select m.user_id, u.email::text, m.role, m.team_role, m.created_at
  from memberships m
  join auth.users u on u.id = m.user_id
  where m.workspace_id = p_workspace
    and m.deleted_at is null
    and exists (
      select 1 from memberships mine
      where mine.workspace_id = p_workspace and mine.user_id = auth.uid() and mine.deleted_at is null
    )
  order by m.created_at;
$$;

commit;
