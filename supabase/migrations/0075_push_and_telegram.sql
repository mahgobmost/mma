-- Where an alert goes when nobody is looking at the page.
--
-- A browser that asked to be told keeps a subscription here: its endpoint and its two keys, tied to
-- the person who granted it and to the workspace it speaks for. Telegram gets its own place with no
-- token in it: the channel exists, and it stays silent until the owner brings a bot token himself.
begin;

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_workspace_idx on push_subscriptions (workspace_id);

alter table push_subscriptions enable row level security;

-- A subscription belongs to the person who made it: only they see it, replace it, or drop it. The
-- insert also has to name a workspace they belong to, so a subscription cannot be attached to
-- somebody else's workspace.
create policy push_subscriptions_select on push_subscriptions for select using (user_id = auth.uid());
create policy push_subscriptions_insert on push_subscriptions for insert
  with check (user_id = auth.uid() and is_workspace_member(workspace_id));
create policy push_subscriptions_update on push_subscriptions for update using (user_id = auth.uid());
create policy push_subscriptions_delete on push_subscriptions for delete using (user_id = auth.uid());

create table if not exists telegram_bindings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references workspaces(id) on delete cascade,
  chat_id text,
  bot_token text,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table telegram_bindings enable row level security;

create policy telegram_bindings_read on telegram_bindings for select using (is_workspace_member(workspace_id));
create policy telegram_bindings_write on telegram_bindings for insert with check (is_workspace_editor(workspace_id));
create policy telegram_bindings_update on telegram_bindings for update using (is_workspace_editor(workspace_id));

commit;
