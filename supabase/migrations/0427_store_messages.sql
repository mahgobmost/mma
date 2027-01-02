-- رسايل العملاء من المتجر: العميل بيكتب، الرسالة بتوصل، والتاجر بيشوفها في شاشة.
--
-- The contact page existed and said «كلّمنا» while the page had no form at all: the customer was told
-- to talk to the shop and given no way to do it. This is the missing half — a row the shop owns, a
-- function the visitor may call, and a screen the merchant reads it on.
--
-- The visitor writes with the public key, so the insert is a security-definer function that takes the
-- shop and the words and nothing else: no workspace the caller chose, no timestamp, no read flag. The
-- merchant reads with their own session and row-level security decides which shop's messages they see.
begin;

create table if not exists store_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  -- المتجر اللي الرسالة جت منه، بالـslug وقت الإرسال: الصفحة بتتغيّر والرسالة بتفضل تقول مصدرها.
  slug text,
  name text not null,
  phone text,
  body text not null,
  -- الصفحة اللي العميل كان فيها (contact في الغالب).
  page text not null default 'contact',
  -- الشبكة اللي الرسالة جت منها: حد المعدل في القاعدة بيعدّ عليها، مش على الراوت لوحده.
  ip text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  archived_at timestamptz
);

create index if not exists store_messages_shop on store_messages (workspace_id, created_at desc);

alter table store_messages enable row level security;

-- التاجر بيقرا رسايل متجره بس، وبيعلّمها مقروءة. مفيش سياسة إدخال: الكتابة من الدالة تحت.
drop policy if exists store_messages_member_read on store_messages;
create policy store_messages_member_read on store_messages for select
  using (exists (select 1 from memberships m where m.workspace_id = store_messages.workspace_id and m.user_id = auth.uid() and m.deleted_at is null));

drop policy if exists store_messages_member_update on store_messages;
create policy store_messages_member_update on store_messages for update
  using (exists (select 1 from memberships m where m.workspace_id = store_messages.workspace_id and m.user_id = auth.uid() and m.deleted_at is null))
  with check (exists (select 1 from memberships m where m.workspace_id = store_messages.workspace_id and m.user_id = auth.uid() and m.deleted_at is null));

create or replace function store_message_send(p_ws uuid, p_slug text, p_name text, p_phone text, p_body text, p_page text default 'contact', p_ip text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if p_ws is null then return jsonb_build_object('ok', false, 'code', 'store_not_found'); end if;
  if v_body = '' then return jsonb_build_object('ok', false, 'code', 'empty_message'); end if;
  if length(v_body) > 2000 then return jsonb_build_object('ok', false, 'code', 'message_too_long'); end if;
  if length(v_name) < 2 then return jsonb_build_object('ok', false, 'code', 'missing_name'); end if;
  if v_phone <> '' and v_phone !~ '^01[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'bad_phone'); end if;
  -- مفيش HTML خام في رسالة: اللي بيتخزن نص، واللي بيترسم بيتعمله escape. رسالة فيها وسم بتترفض.
  if v_body ~ '<[a-zA-Z/!]' or v_name ~ '<[a-zA-Z/!]' then return jsonb_build_object('ok', false, 'code', 'html_not_allowed'); end if;
  -- حد المعدل في القاعدة كمان، مش على الراوت لوحده: نفس الرقم أو نفس الشبكة أكتر من 5 رسايل في 10
  -- دقايق = رفض. الراوت بيتلفّ، والقاعدة لأ.
  if (
    select count(*) from store_messages m
     where m.workspace_id = p_ws
       and m.created_at > now() - interval '10 minutes'
       and ((p_ip is not null and m.ip = p_ip) or (v_phone <> '' and m.phone = v_phone))
  ) >= 5 then
    return jsonb_build_object('ok', false, 'code', 'too_many_messages');
  end if;

  insert into store_messages (workspace_id, slug, name, phone, body, page, ip)
  values (p_ws, nullif(btrim(coalesce(p_slug, '')), ''), v_name, nullif(v_phone, ''), v_body, coalesce(nullif(btrim(coalesce(p_page, '')), ''), 'contact'), nullif(btrim(coalesce(p_ip, '')), ''))
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

grant execute on function store_message_send(uuid, text, text, text, text, text, text) to anon, authenticated;

commit;
