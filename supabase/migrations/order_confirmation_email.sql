-- إيميل تأكيد الأوردر: عنوان العميل، وسجل اللي اتبعت.
--
-- المتجر بياخد اسم وتليفون ومحافظة — مفيش إيميل. العمود ده بيبدأ فاضي، والرسالة بتتبعت لما يبقى فيه عنوان:
-- إما العميل كتبه في الشيك أوت (لما الصفحة تجمعه)، أو التاجر كتبه من تفاصيل الأوردر لأوردر جاله بالتليفون.
--
-- `order_emails` سجل مش طابور: كل محاولة ليها صف بحالتها وسبب فشلها، عشان «الإيميل اتبعت» تبقى حقيقة مقروءة
-- مش افتراض. والصف مش بيتشال لو الإرسال فشل — الفشل نفسه معلومة.
begin;

alter table landing_orders add column if not exists email text;

create table if not exists order_emails (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  order_id uuid not null references landing_orders(id) on delete cascade,
  to_email text not null,
  subject text not null,
  status text not null default 'sent' check (status in ('sent', 'failed')),
  provider text not null default 'brevo',
  provider_id text,
  error text,
  created_by uuid,
  sent_at timestamptz not null default now()
);

create index if not exists order_emails_order_idx on order_emails (order_id, sent_at desc);
create index if not exists order_emails_ws_idx on order_emails (workspace_id, sent_at desc);

alter table order_emails enable row level security;

drop policy if exists order_emails_read on order_emails;
create policy order_emails_read on order_emails for select to authenticated
  using (is_workspace_member(workspace_id));

drop policy if exists order_emails_insert on order_emails;
create policy order_emails_insert on order_emails for insert to authenticated
  with check (is_workspace_member(workspace_id));

grant select, insert on order_emails to authenticated;

commit;
