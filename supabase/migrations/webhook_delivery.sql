-- ويب هوكس صادرة: تسجيل endpoint، سر مشفّر بيظهر مرة واحدة، تسليم موقّع بمحاولات متزايدة،
-- وسجل تسليمات. (الرقم بيتحدد عند الدمج — الملف بلا رقم بقاعدة المشروع.)
--
-- الحدث بيتسجل في القاعدة جوّه معاملة الأوردر نفسه (تريجر على `landing_orders`)، مش في الراوت:
--   ١) راوت الأوردر ممنوع يتلمس.
--   ٢) الأهم: الحدث مايضيعش لو العامل وقع بعد الأوردر — الصف مكتوب، والتسليم بيستنى دوره.
--   ٣) والتريجر مايقدرش يمنع أوردر عميل: أي استثناء جوّاه بيتلغي وبيتسجل، والأوردر بيمشي.
--
-- السر مشفّر في القاعدة (`pgp_sym_encrypt`) بمفتاح من `app.webhook_key`. لو المفتاح مش متظبط،
-- إنشاء الـendpoint **بيفشل** (`webhook_key_missing`) — أسوأ حاجة إنه ينجح وسره مكشوف أو ميت.
-- جدول الأسرار RLS مفعّل عليه **بلا أي سياسة**: التاجر مش شايفه، والـservice_role بس بيقراه.

begin;

-- ١) الجداول

create table if not exists public.webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  organization_id uuid,
  url text not null,
  events text[] not null default array['landing.order.created']::text[],
  active boolean not null default true,
  disabled_at timestamptz,
  disabled_reason text,
  consecutive_failures integer not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint webhook_endpoints_https check (url ~ '^https://[^[:space:]]+$'),
  constraint webhook_endpoints_events_known check (
    events <@ array['landing.order.created', 'test.ping']::text[] and array_length(events, 1) >= 1
  )
);

-- نفس العنوان مرتين في نفس المتجر = تسليمين للحدث الواحد. القيد بيمنعها من الأصل.
create unique index if not exists webhook_endpoints_workspace_url_key
  on public.webhook_endpoints (workspace_id, url);

create table if not exists public.webhook_secrets (
  endpoint_id uuid primary key references public.webhook_endpoints(id) on delete cascade,
  secret_enc bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists public.webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid not null references public.webhook_endpoints(id) on delete cascade,
  workspace_id uuid not null,
  event text not null,
  -- حتمي: `order:<id>`. القيد اللي تحته هو اللي بيمنع التسليم المكرر — مش اجتهاد في الكود.
  event_id text not null,
  payload jsonb not null,
  status text not null default 'pending',
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  next_attempt_at timestamptz not null default now(),
  last_status_code integer,
  last_error text,
  first_attempt_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  constraint webhook_deliveries_status check (status in ('pending', 'delivered', 'failed')),
  constraint webhook_deliveries_once unique (endpoint_id, event_id)
);

create index if not exists webhook_deliveries_due_idx
  on public.webhook_deliveries (next_attempt_at) where status = 'pending';

create index if not exists webhook_deliveries_endpoint_idx
  on public.webhook_deliveries (endpoint_id, created_at desc);

-- ٢) الصلاحيات والسياسات

alter table public.webhook_endpoints enable row level security;
alter table public.webhook_secrets enable row level security;
alter table public.webhook_deliveries enable row level security;

-- التاجر وفريقه بيشوفوا الـendpoints والتسليمات. مفيش سياسة كتابة: كل كتابة من دالة بتتحقق من الدور.
drop policy if exists webhook_endpoints_read on public.webhook_endpoints;
create policy webhook_endpoints_read on public.webhook_endpoints for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists webhook_deliveries_read on public.webhook_deliveries;
create policy webhook_deliveries_read on public.webhook_deliveries for select to authenticated
  using (public.is_workspace_member(workspace_id));

-- الأسرار: RLS مفعّل، ومفيش سياسة واحدة — يعني `authenticated` و`anon` مايقراوش صف واحد،
-- حتى لو المفتاح العام اتحط في إيدهم.
revoke all on public.webhook_secrets from anon, authenticated;
revoke all on public.webhook_endpoints from anon;
revoke all on public.webhook_deliveries from anon;
grant select on public.webhook_endpoints to authenticated;
grant select on public.webhook_deliveries to authenticated;
grant select on public.webhook_secrets to service_role;
grant select, insert, update, delete on public.webhook_endpoints to service_role;
grant select, insert, update, delete on public.webhook_deliveries to service_role;

-- ٣) الدوال

-- مفتاح التشفير. مفيش مفتاح = مفيش endpoint: الفشل بصوت عالي أرخص من سر مكشوف.
create or replace function public.webhook_key()
returns text
language plpgsql
stable
set search_path = public, extensions
as $$
declare
  v_key text := nullif(btrim(coalesce(current_setting('app.webhook_key', true), '')), '');
begin
  if v_key is null or length(v_key) < 16 then
    raise exception 'webhook_key_missing';
  end if;
  return v_key;
end
$$;

create or replace function public.webhook_create_endpoint(
  p_workspace_id uuid,
  p_url text,
  p_events text[] default array['landing.order.created']::text[]
)
returns table (id uuid, secret text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key text;
  v_secret text;
  v_id uuid;
  v_events text[] := coalesce(p_events, array['landing.order.created']::text[]);
begin
  if not public.is_workspace_editor(p_workspace_id) then
    raise exception 'not_allowed_to_write_webhooks';
  end if;
  if p_url is null or p_url !~ '^https://[^[:space:]]+$' then
    raise exception 'webhook_url_must_be_https';
  end if;

  v_key := public.webhook_key();
  v_secret := 'whsec_' || encode(gen_random_bytes(32), 'hex');

  insert into public.webhook_endpoints (workspace_id, organization_id, url, events, created_by)
  values (p_workspace_id, (select w.organization_id from public.workspaces w where w.id = p_workspace_id), p_url, v_events, auth.uid())
  returning webhook_endpoints.id into v_id;

  insert into public.webhook_secrets (endpoint_id, secret_enc)
  values (v_id, pgp_sym_encrypt(v_secret, v_key));

  return query select v_id, v_secret;
end
$$;

-- توليد سر جديد بيلغي القديم: المستقبِل اللي بيتحقق بالسر القديم بيرفض من اللحظة دي.
create or replace function public.webhook_rotate_secret(p_endpoint_id uuid)
returns table (id uuid, secret text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key text;
  v_secret text;
  v_ws uuid;
begin
  select workspace_id into v_ws from public.webhook_endpoints where webhook_endpoints.id = p_endpoint_id;
  if v_ws is null then
    raise exception 'webhook_endpoint_not_found';
  end if;
  if not public.is_workspace_editor(v_ws) then
    raise exception 'not_allowed_to_write_webhooks';
  end if;

  v_key := public.webhook_key();
  v_secret := 'whsec_' || encode(gen_random_bytes(32), 'hex');

  insert into public.webhook_secrets (endpoint_id, secret_enc)
  values (p_endpoint_id, pgp_sym_encrypt(v_secret, v_key))
  on conflict (endpoint_id) do update set secret_enc = excluded.secret_enc, created_at = now();

  return query select p_endpoint_id, v_secret;
end
$$;

-- تشغيل/تعطيل بإيد التاجر. التعطيل التلقائي بيكتب نفس العمودين، فالسبب بيبان في نفس المكان.
create or replace function public.webhook_set_active(p_endpoint_id uuid, p_active boolean)
returns table (endpoint_id uuid, is_active boolean, disabled_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws uuid;
begin
  select workspace_id into v_ws from public.webhook_endpoints where webhook_endpoints.id = p_endpoint_id;
  if v_ws is null then
    raise exception 'webhook_endpoint_not_found';
  end if;
  if not public.is_workspace_editor(v_ws) then
    raise exception 'not_allowed_to_write_webhooks';
  end if;

  update public.webhook_endpoints
     set active = p_active,
         disabled_at = case when p_active then null else coalesce(disabled_at, now()) end,
         disabled_reason = case when p_active then null else coalesce(disabled_reason, 'اتعطّل بإيد التاجر') end,
         consecutive_failures = case when p_active then 0 else consecutive_failures end,
         updated_at = now()
   where webhook_endpoints.id = p_endpoint_id;

  return query select e.id, e.active, e.disabled_at from public.webhook_endpoints e where e.id = p_endpoint_id;
end
$$;

-- مسح الـendpoint بإيد التاجر. التسليمات بتمشي معاه (on delete cascade).
create or replace function public.webhook_delete_endpoint(p_endpoint_id uuid)
returns table (deleted uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws uuid;
begin
  select workspace_id into v_ws from public.webhook_endpoints where webhook_endpoints.id = p_endpoint_id;
  if v_ws is null then
    raise exception 'webhook_endpoint_not_found';
  end if;
  if not public.is_workspace_editor(v_ws) then
    raise exception 'not_allowed_to_write_webhooks';
  end if;
  delete from public.webhook_endpoints where webhook_endpoints.id = p_endpoint_id;
  return query select p_endpoint_id;
end
$$;

-- إرسال تجريبي: صف تسليم عادي، بيمشي بنفس الطريق — مش مسار تاني بيتظبط لوحده.
create or replace function public.webhook_test_ping(p_endpoint_id uuid)
returns table (delivery_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ws uuid;
  v_id uuid;
begin
  select workspace_id into v_ws from public.webhook_endpoints where webhook_endpoints.id = p_endpoint_id;
  if v_ws is null then
    raise exception 'webhook_endpoint_not_found';
  end if;
  if not public.is_workspace_editor(v_ws) then
    raise exception 'not_allowed_to_write_webhooks';
  end if;

  insert into public.webhook_deliveries (endpoint_id, workspace_id, event, event_id, payload)
  values (p_endpoint_id, v_ws, 'test.ping', 'test:' || gen_random_uuid()::text,
          jsonb_build_object('message', 'اختبار من Brandmind', 'sent_at', now()))
  returning webhook_deliveries.id into v_id;

  return query select v_id;
end
$$;

-- السر مفكوك للعامل بس. الدالة security definer وممنوحة لـservice_role، وبترفض أي دور تاني
-- حتى لو الصلاحية اتوسّعت بالغلط.
create or replace function public.webhook_secret(p_endpoint_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key text;
  v_enc bytea;
begin
  if current_setting('role', true) is distinct from 'service_role' then
    raise exception 'webhook_secret_service_only';
  end if;
  select secret_enc into v_enc from public.webhook_secrets where endpoint_id = p_endpoint_id;
  if v_enc is null then
    return null;
  end if;
  v_key := public.webhook_key();
  return pgp_sym_decrypt(v_enc, v_key);
end
$$;

-- استلام دفعة مستحقة: قفل الصف بـ`for update skip locked` ومدة سماح دقيقتين، فدورتين متزامنتين
-- ماياخدوش نفس الصف. اللي بياخده بيكمّل عليه بـ`webhook_record`.
create or replace function public.webhook_claim(p_limit integer default 20)
returns setof public.webhook_deliveries
language sql
security definer
set search_path = public
as $$
  with due as (
    select d.id
      from public.webhook_deliveries d
     where d.status = 'pending'
       and d.next_attempt_at <= now()
     order by d.next_attempt_at
     limit least(greatest(coalesce(p_limit, 20), 1), 100)
     for update skip locked
  )
  update public.webhook_deliveries d
     set next_attempt_at = now() + interval '2 minutes'
    from due
   where d.id = due.id
  returning d.*;
$$;

-- نتيجة محاولة واحدة: المحاولة بتتعد، والفشل بيتجدول بفاصل أطول، وبعد آخر محاولة `failed`.
-- عدّاد الفشل المتتالي على الـendpoint بيتصفّر بأول نجاح (وإلا endpoint اشتغل شهر واتعطّل على فشل قديم)،
-- وبيتعطّل تلقائيًا عند ٢٠ فشل ورا بعض والسبب مكتوب.
create or replace function public.webhook_record(
  p_delivery_id uuid,
  p_ok boolean,
  p_status_code integer default null,
  p_error text default null
)
-- أسماء الأعمدة الراجعة مش أسماء أعمدة الجدول: نفس الاسم في OUT وUPDATE بيعمل "column reference is ambiguous".
returns table (delivery_status text, attempts_made integer, retry_at timestamptz, endpoint_disabled boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  d record;
  v_attempts integer;
  v_status text;
  v_next timestamptz;
  v_wait integer;
begin
  select * into d from public.webhook_deliveries where id = p_delivery_id for update;
  if not found then
    raise exception 'webhook_delivery_not_found';
  end if;

  v_attempts := d.attempts + 1;

  if p_ok then
    v_status := 'delivered';
  elsif v_attempts >= d.max_attempts then
    v_status := 'failed';
  else
    v_status := 'pending';
    -- المحاولة الأولى فورًا (الجدولة نفسها)، وبعدها ٦٠ ثانية، وبعدها ٣٠٠. الفواصل متزايدة بالتصميم.
    v_wait := (array[60, 300])[least(v_attempts, 2)];
    v_next := now() + make_interval(secs => v_wait);
  end if;

  update public.webhook_deliveries
     set status = v_status,
         attempts = v_attempts,
         last_status_code = p_status_code,
         last_error = left(coalesce(p_error, ''), 500),
         first_attempt_at = coalesce(first_attempt_at, now()),
         delivered_at = case when p_ok then now() else delivered_at end,
         next_attempt_at = coalesce(v_next, next_attempt_at)
   where webhook_deliveries.id = p_delivery_id;

  if p_ok then
    update public.webhook_endpoints
       set consecutive_failures = 0, updated_at = now()
     where webhook_endpoints.id = d.endpoint_id;
  else
    update public.webhook_endpoints
       set consecutive_failures = consecutive_failures + 1, updated_at = now()
     where webhook_endpoints.id = d.endpoint_id;

    update public.webhook_endpoints
       set disabled_at = now(),
           disabled_reason = 'اتعطّل تلقائيًا بعد ' || consecutive_failures || ' تسليم فاشل ورا بعض'
     where webhook_endpoints.id = d.endpoint_id
       and disabled_at is null
       and consecutive_failures >= 20;
  end if;

  return query
    select x.status, x.attempts, x.next_attempt_at, (e.disabled_at is not null)
      from public.webhook_deliveries x
      join public.webhook_endpoints e on e.id = x.endpoint_id
     where x.id = p_delivery_id;
end
$$;

-- ٤) التسجيل عند الأوردر الجديد
--
-- جوّه معاملة الأوردر: الصف بيتكتب قبل ما المعاملة تخلص، فلو العامل وقع بعدها الحدث مستني مش ضايع.
-- وأي استثناء هنا بيتلغي: ويب هوك بايظ مايمنعش أوردر عميل.
create or replace function public.webhook_enqueue_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  e record;
begin
  for e in
    select w.id
      from public.webhook_endpoints w
     where w.workspace_id = new.workspace_id
       and w.active
       and w.disabled_at is null
       and 'landing.order.created' = any (w.events)
  loop
    insert into public.webhook_deliveries (endpoint_id, workspace_id, event, event_id, payload)
    values (
      e.id,
      new.workspace_id,
      'landing.order.created',
      'order:' || new.id::text,
      jsonb_build_object(
        'order_id', new.id,
        'order_no', new.order_no,
        'status', new.status,
        'total', new.total,
        'currency', 'EGP',
        'customer', jsonb_build_object('name', new.name, 'phone', new.phone, 'governorate', new.governorate),
        'created_at', new.created_at
      )
    )
    on conflict on constraint webhook_deliveries_once do nothing;
  end loop;
  return new;
exception when others then
  -- مايمنعش الأوردر. الرسالة بتوصل للوج، والصف مش موجود — واللي بعده بيكمّل.
  raise warning 'webhook_enqueue_failed %: %', sqlstate, sqlerrm;
  return new;
end
$$;

drop trigger if exists landing_orders_webhook on public.landing_orders;
create trigger landing_orders_webhook
  after insert on public.landing_orders
  for each row execute function public.webhook_enqueue_order();

-- ٥) صلاحيات الدوال
revoke all on function public.webhook_key() from public, anon, authenticated;
revoke all on function public.webhook_create_endpoint(uuid, text, text[]) from public, anon;
revoke all on function public.webhook_rotate_secret(uuid) from public, anon;
revoke all on function public.webhook_set_active(uuid, boolean) from public, anon;
revoke all on function public.webhook_test_ping(uuid) from public, anon;
revoke all on function public.webhook_delete_endpoint(uuid) from public, anon;
revoke all on function public.webhook_secret(uuid) from public, anon, authenticated;
revoke all on function public.webhook_claim(integer) from public, anon, authenticated;
revoke all on function public.webhook_record(uuid, boolean, integer, text) from public, anon, authenticated;
revoke all on function public.webhook_enqueue_order() from public, anon, authenticated;

grant execute on function public.webhook_create_endpoint(uuid, text, text[]) to authenticated, service_role;
grant execute on function public.webhook_rotate_secret(uuid) to authenticated, service_role;
grant execute on function public.webhook_set_active(uuid, boolean) to authenticated, service_role;
grant execute on function public.webhook_test_ping(uuid) to authenticated, service_role;
grant execute on function public.webhook_delete_endpoint(uuid) to authenticated, service_role;
grant execute on function public.webhook_key() to service_role;
grant execute on function public.webhook_secret(uuid) to service_role;
grant execute on function public.webhook_claim(integer) to service_role;
grant execute on function public.webhook_record(uuid, boolean, integer, text) to service_role;

commit;
