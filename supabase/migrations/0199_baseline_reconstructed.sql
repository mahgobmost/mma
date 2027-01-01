-- ============================================================================
-- 0199_baseline_reconstructed.sql
-- ============================================================================
-- الحالة المُعاد بناؤها للـschema حتى 0233. المايغريشنات 0199-0233 الأصلية
-- مفقودة - الملف ده بديل، مش تاريخ.
-- لا تحاول تشغيله على قاعدة فيها الجداول دي بالفعل.
--
-- المصدر: pg_dump 17.12 --schema-only --no-owner --schema=public
-- من مشروع Supabase الحى (ref: ngxfuixevxvzkibikhub) بتاريخ 2027-01-01.
-- مأخوذ بعد تطبيق 0288، فالملف بيمثّل الحالة النهائية للـschema كاملة
-- (مش 0233 بس). لو هتستخدمه كأساس للبناء، ده مقصود: هو يوصّل قاعدة فاضية
-- لنفس الحالة الحالية، وبعد كده المايغريشنات 0234-0288 بتتخطى لأنها already applied.
--
-- مفيش فيه: بيانات، ولا تاريخ مايغريشنات، ولا rollback لكل خطوة.
--
-- المتطلبات قبل التشغيل (كلها extensions مفعّلة على مشروع Supabase افتراضيًا):
--   pgcrypto, uuid-ossp, pg_cron, supabase_vault
-- ============================================================================

-- ---------------------------------------------------------------------------
-- حماية: لو الـschema موجود بالفعل، اخرج من غير ما تعمل حاجة.
-- ---------------------------------------------------------------------------
do $baseline_guard$
begin
  if to_regclass('public.workspaces') is not null then
    raise exception
      '0199_baseline_reconstructed: الـschema موجود بالفعل (public.workspaces موجود). الملف ده للبناء من الصفر بس - اتوقف من غير أي تغيير.'
      using errcode = 'object_not_in_prerequisite_state',
            hint = 'لو القاعدة فيها الجداول، سيب الملف ما يتنفذش. شغّله بس على قاعدة فاضية.';
  end if;
end
$baseline_guard$;

--
-- ملاحظة: سطور ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin معطّلة (13 سطر).
-- السبب: بتتطبق بدور postgres اللي مش مالك الـdefault ACL بتاع supabase_admin،
-- فبترمي: permission denied to change default privileges.
-- مش محتاجينها في البناء: الافتراضيات بتتظبط تلقائيًا لما الكائنات تتكريت بدور postgres.
--
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pg_cron;



-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.12 (Ubuntu 17.12-1.pgdg22.04+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA IF NOT EXISTS public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: approval_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.approval_status AS ENUM (
    'pending',
    'approved',
    'rejected'
);


--
-- Name: approval_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.approval_type AS ENUM (
    'positioning',
    'publish',
    'spend',
    'offer_change',
    'tag_promotion'
);


--
-- Name: claim_tag; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.claim_tag AS ENUM (
    'FACT',
    'INFERENCE',
    'ASSUMPTION',
    'MISSING'
);


--
-- Name: confidence_level; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.confidence_level AS ENUM (
    'high',
    'medium',
    'low'
);


--
-- Name: member_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.member_role AS ENUM (
    'owner',
    'editor',
    'viewer'
);


--
-- Name: project_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.project_status AS ENUM (
    'draft',
    'running',
    'waiting_approval',
    'done'
);


--
-- Name: run_mode; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.run_mode AS ENUM (
    'full',
    'single_stage',
    'asset'
);


--
-- Name: run_stage_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.run_stage_status AS ENUM (
    'pending',
    'running',
    'done',
    'stale',
    'rejected',
    'flagged',
    'needs_user'
);


--
-- Name: run_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.run_status AS ENUM (
    'queued',
    'running',
    'paused_approval',
    'failed',
    'done',
    'canceled',
    'paused_quota',
    'stalled'
);


--
-- Name: accept_workspace_invite(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.accept_workspace_invite(p_token uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_invite workspace_invites;
  v_email text;
  v_org uuid;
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

  select organization_id into v_org from workspaces where id = v_invite.workspace_id;
  if v_org is null then raise exception 'workspace_has_no_organization'; end if;

  insert into memberships (workspace_id, organization_id, user_id, role, created_by)
  values (v_invite.workspace_id, v_org, auth.uid(), v_invite.role, auth.uid())
  on conflict (workspace_id, user_id) do update
    set deleted_at = null,
        organization_id = excluded.organization_id,
        role = excluded.role,
        updated_at = now();

  update workspace_invites
  set status = 'accepted', accepted_by = auth.uid(), accepted_at = now()
  where id = v_invite.id;

  return v_invite.workspace_id;
end $$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: brand_brain_fields; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.brand_brain_fields (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    section_key text NOT NULL,
    field_key text NOT NULL,
    item_key text DEFAULT 'default'::text NOT NULL,
    value jsonb,
    tag public.claim_tag DEFAULT 'MISSING'::public.claim_tag NOT NULL,
    source text,
    confidence public.confidence_level,
    missing_question text,
    author text DEFAULT 'user'::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone,
    organization_id uuid NOT NULL
);


--
-- Name: approve_brand_brain_proposal(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.approve_brand_brain_proposal(p_proposal uuid, p_note text DEFAULT NULL::text) RETURNS public.brand_brain_fields
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  p brand_brain_proposals;
  v_section text;
  v_field text;
  v_prev brand_brain_fields;
  v_row brand_brain_fields;
begin
  select * into p from brand_brain_proposals where id = p_proposal for update;
  if not found then raise exception 'proposal_not_found'; end if;
  if not is_workspace_owner(p.workspace_id) then raise exception 'not_workspace_owner'; end if;
  if p.status <> 'pending' then raise exception 'proposal_already_decided:%', p.status; end if;

  v_section := split_part(p.field, '.', 1);
  v_field := split_part(p.field, '.', 2);

  -- Promoting an INFERENCE or ASSUMPTION to FACT is a decision, and the write guard asks
  -- for an approved tag_promotion before it lets the value through. Approving this
  -- proposal IS that decision, so record it where the guard looks instead of bypassing
  -- the guard.
  select * into v_prev from brand_brain_fields
    where project_id = p.project_id
      and section_key = v_section
      and field_key = v_field
      and item_key = 'default';

  if v_prev.id is not null and v_prev.tag in ('INFERENCE', 'ASSUMPTION') and p.tag = 'FACT' then
    insert into approvals (workspace_id, project_id, type, status, payload, note, decided_by, decided_at, created_by)
    values (p.workspace_id, p.project_id, 'tag_promotion', 'approved',
            jsonb_build_object('field', v_section || '.' || v_field || '.default', 'proposal_id', p.id),
            p_note, auth.uid(), now(), auth.uid());
  end if;

  v_row := bb_write(
    p.project_id, v_section, v_field, 'default',
    p.value, p.tag, p.source,
    (case p.tag when 'FACT' then 'high' when 'INFERENCE' then 'medium' else 'low' end)::confidence_level,
    'اعتماد مقترح وكيل' || coalesce(': ' || p_note, ''),
    'agent'
  );

  update brand_brain_proposals
     set status = 'approved',
         decided_by = auth.uid(),
         decided_at = now(),
         decision_note = p_note
   where id = p_proposal;

  return v_row;
end $$;


--
-- Name: archive_orders(uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.archive_orders(p_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare n integer;
begin
  if p_ids is null or array_length(p_ids, 1) is null then
    return 0;
  end if;

  -- قفل الصفوف المستهدفة الأول (نفس الشرط بالحرف) عشان مفيش تعديل يتزحلق في النص
  perform 1
     from public.landing_orders o
    where o.id = any(p_ids)
      and o.archived_at is null
      and public.is_workspace_editor(o.workspace_id)
      for update;

  update public.landing_orders o
     set archived_at = now()
   where o.id = any(p_ids)
     and o.archived_at is null
     and public.is_workspace_editor(o.workspace_id);
  get diagnostics n = row_count;
  return n;
end
$$;


--
-- Name: audit_row_change(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_row_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_new      jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_old      jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_ws       uuid;
  v_org      uuid;
  v_id       text;
  v_before   jsonb;
  v_after    jsonb;
begin
  v_ws  := coalesce((v_new->>'workspace_id')::uuid, (v_old->>'workspace_id')::uuid);
  v_org := coalesce((v_new->>'organization_id')::uuid, (v_old->>'organization_id')::uuid);
  v_id  := coalesce(v_new->>'id', v_old->>'id');

  if tg_op = 'UPDATE' then
    -- الأعمدة اللي اتغيّرت بس — مش الصف كله
    select jsonb_object_agg(k, v) into v_before
      from jsonb_each(v_old) e(k, v)
     where v_new->k is distinct from v;
    select jsonb_object_agg(k, v) into v_after
      from jsonb_each(v_new) e(k, v)
     where v_old->k is distinct from v;

    -- صفحة الهبوط: الـbody هو الصفحة كلها — بنسجل إنه اتغيّر وحجمه، مش محتواه،
    -- وإلا كل حفظ صفحة بيضاعف حجم السجل.
    if tg_table_name = 'landing_pages' then
      if v_before ? 'body' then
        v_before := (v_before - 'body') || jsonb_build_object('body_len', length(v_old->>'body'));
      end if;
      if v_after ? 'body' then
        v_after := (v_after - 'body') || jsonb_build_object('body_len', length(v_new->>'body'));
      end if;
    end if;

    -- الأعمدة الميكانيكية: بتتغيّر مع كل تحديث ومش تغيير حقيقي
    v_before := v_before - 'updated_at' - 'version';
    v_after  := v_after  - 'updated_at' - 'version';

    if v_before is null or v_before = '{}'::jsonb then v_before := null; end if;
    if v_after  is null or v_after  = '{}'::jsonb then v_after  := null; end if;

    if v_before is null and v_after is null then
      return null;  -- مفيش تغيير حقيقي
    end if;
  else
    v_before := v_old;
    v_after  := v_new;
  end if;

  insert into public.audit_log (workspace_id, organization_id, actor_id, action, entity, entity_id, before, after)
  values (v_ws, v_org, auth.uid(), lower(tg_op), tg_table_name, v_id, v_before, v_after);

  return null;
end;
$$;


--
-- Name: bb_write(uuid, text, text, text, jsonb, public.claim_tag, text, public.confidence_level, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bb_write(p_project uuid, p_section text, p_field text, p_item text, p_value jsonb, p_tag public.claim_tag, p_source text, p_confidence public.confidence_level, p_reason text, p_author text) RETURNS public.brand_brain_fields
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_ws uuid; v_org uuid; v_prev brand_brain_fields; v_version int; v_diff jsonb; v_row brand_brain_fields;
begin
  select workspace_id, organization_id into v_ws, v_org from projects where id = p_project and deleted_at is null;
  if v_ws is null then raise exception 'project_not_found'; end if;
  if not is_workspace_editor(v_ws) then raise exception 'not_authorized'; end if;
  if not has_permission(v_org, 'brand_brain.write') then raise exception 'missing_permission:brand_brain.write'; end if;

  if p_tag = 'FACT' and coalesce(btrim(p_source), '') = '' then
    raise exception 'fact_requires_source';
  end if;
  if p_tag <> 'MISSING' and (p_value is null or p_value = 'null'::jsonb or p_value = '""'::jsonb) then
    raise exception 'value_required';
  end if;
  if p_tag = 'MISSING' and p_value is not null and p_value <> 'null'::jsonb then
    raise exception 'missing_must_be_empty';
  end if;

  select * into v_prev from brand_brain_fields
    where project_id = p_project and section_key = p_section and field_key = p_field and item_key = p_item;

  if v_prev.id is not null and v_prev.tag in ('INFERENCE','ASSUMPTION') and p_tag = 'FACT' then
    if not exists (select 1 from approvals a where a.project_id = p_project and a.type = 'tag_promotion'
      and a.status = 'approved' and a.payload->>'field' = p_section || '.' || p_field || '.' || p_item) then
      raise exception 'tag_promotion_requires_approval';
    end if;
  end if;

  select coalesce(max(version),0) + 1 into v_version from brand_brain_versions where project_id = p_project;
  v_diff := jsonb_build_object(
    'before', case when v_prev.id is null then null else jsonb_build_object('value',v_prev.value,'tag',v_prev.tag,'source',v_prev.source,'confidence',v_prev.confidence) end,
    'after', jsonb_build_object('value',p_value,'tag',p_tag,'source',p_source,'confidence',p_confidence)
  );

  insert into brand_brain_versions (workspace_id, organization_id, project_id, version, section_key, field_key, item_key, value, tag, source, confidence, diff, reason, author, created_by)
  values (v_ws, v_org, p_project, v_version, p_section, p_field, p_item, p_value, p_tag, p_source, p_confidence, v_diff, p_reason, p_author, auth.uid());

  insert into brand_brain_fields (workspace_id, organization_id, project_id, section_key, field_key, item_key, value, tag, source, confidence, author, version, created_by)
  values (v_ws, v_org, p_project, p_section, p_field, p_item, p_value, p_tag, p_source, p_confidence, p_author, v_version, auth.uid())
  on conflict (project_id, section_key, field_key, item_key) do update
    set value = excluded.value, tag = excluded.tag, source = excluded.source, confidence = excluded.confidence,
        author = excluded.author, version = excluded.version, updated_at = now()
  returning * into v_row;

  insert into audit_log (workspace_id, organization_id, actor_id, action, entity, entity_id, before, after)
  values (v_ws, v_org, auth.uid(), 'brand_brain.write', 'brand_brain_fields', v_row.id::text,
          case when v_prev.id is null then null else to_jsonb(v_prev) end, to_jsonb(v_row));
  return v_row;
end $$;


--
-- Name: cart_update(text, jsonb, numeric, text, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cart_update(p_token text, p_lines jsonb DEFAULT NULL::jsonb, p_subtotal numeric DEFAULT NULL::numeric, p_phone text DEFAULT NULL::text, p_workspace uuid DEFAULT NULL::uuid, p_store uuid DEFAULT NULL::uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
declare
  v_workspace uuid;
  v_store uuid;
begin
  -- `p_subtotal` is kept in the signature and ignored: the browser's number is not money this shop agreed
  -- to, and the column that used to hold it is gone. Removing the parameter would change the signature and
  -- break every caller that still sends six arguments.
  if p_token is null or length(p_token) < 8 then
    raise exception 'invalid_token';
  end if;
  if p_workspace is null or p_store is null then
    raise exception 'cart_scope_required';
  end if;

  -- 0240: a store the visitor cannot see is not a store they can fill a cart on. `/s/[slug]` renders from
  -- `body.options` + `body.sections` + `body.menu`, and `html` is only the `/l/[id]` path — so «published»
  -- here is a slug plus an options object, not an html string.
  if not exists (
    select 1 from landing_pages p
     where p.id = p_store
       and p.workspace_id = p_workspace
       and p.slug is not null
       and coalesce(jsonb_typeof(p.body->'options'), 'missing') = 'object'
  ) then
    raise exception 'cart_not_found';
  end if;

  select workspace_id, store_id into v_workspace, v_store
    from store_carts
   where token = p_token
     and workspace_id = p_workspace
   limit 1;
  if found and v_store is not null and v_store is distinct from p_store then
    raise exception 'cart_not_found';
  end if;

  insert into store_carts (workspace_id, store_id, token, lines, phone, last_seen_at)
  values (
    p_workspace,
    p_store,
    p_token,
    coalesce(p_lines, '[]'::jsonb),
    p_phone,
    now()
  )
  on conflict (workspace_id, token) do update
     set lines = coalesce(p_lines, store_carts.lines),
         phone = coalesce(p_phone, store_carts.phone),
         store_id = coalesce(store_carts.store_id, excluded.store_id),
         last_seen_at = now()
   -- 0239: a cart does not need more than one write every two seconds. Inside that window the write is
   -- ignored (the row stays as it was) rather than raising: the storefront keeps working, the row stops
   -- being rewritten by a loop. The IP limit lives at the edge, not here.
   where store_carts.last_seen_at < clock_timestamp() - interval '2 seconds';

  -- 0286: سقف السلال لكل مساحة — بنحذف الأقدم فوق 500 بدل ما نرفض الزائر الجديد.
  if (select count(*) from public.store_carts where workspace_id = p_workspace) > 500 then
    delete from public.store_carts
     where workspace_id = p_workspace
       and token in (
         select token from public.store_carts
          where workspace_id = p_workspace
          order by last_seen_at asc nulls first
          offset 500
       );
  end if;
end;
$$;


--
-- Name: FUNCTION cart_update(p_token text, p_lines jsonb, p_subtotal numeric, p_phone text, p_workspace uuid, p_store uuid); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.cart_update(p_token text, p_lines jsonb, p_subtotal numeric, p_phone text, p_workspace uuid, p_store uuid) IS 'أول كتابة للسلة بتنشئ الصف واللي بعدها بتحدّثه — بعد التحقق إن المتجر بتاع المساحة، والتوكن مش متجر تاني.';


--
-- Name: check_refund_amount(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.check_refund_amount() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.status = 'refunded' and new.amount is null then
    raise exception 'refund_amount_required' using errcode = '23514',
      hint = 'المرتجع المردود لازم يكون له مبلغ — اكتب المبلغ اللي اترد فعلًا.';
  end if;
  return null;
end;
$$;


--
-- Name: cleanup_retention(boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cleanup_retention(p_dry_run boolean DEFAULT true) RETURNS TABLE(step_name text, rows_affected bigint)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_n bigint;
begin
  -- 1) إشعارات أقدم من ٩٠ يوم
  if p_dry_run then
    select count(*) into v_n from public.notifications where created_at < now() - interval '90 days';
  else
    delete from public.notifications where created_at < now() - interval '90 days';
    get diagnostics v_n = row_count;
  end if;
  step_name := 'notifications_90d'; rows_affected := v_n; return next;

  -- 2) نداءات الرن أقدم من ٩٠ يوم
  if p_dry_run then
    select count(*) into v_n from public.stage_calls where created_at < now() - interval '90 days';
  else
    delete from public.stage_calls where created_at < now() - interval '90 days';
    get diagnostics v_n = row_count;
  end if;
  step_name := 'stage_calls_90d'; rows_affected := v_n; return next;

  -- 3) مخرجات المراحل: آخر ٢٠٠ لكل مشروع، وأقدم من ٣٠ يوم بس
  if p_dry_run then
    select count(*) into v_n from (
      select id, created_at, row_number() over (partition by project_id order by created_at desc) rn
      from public.stage_outputs
    ) x where rn > 200 and created_at < now() - interval '30 days';
  else
    delete from public.stage_outputs s
     using (
       select id from (
         select id, created_at, row_number() over (partition by project_id order by created_at desc) rn
         from public.stage_outputs
       ) x where rn > 200 and created_at < now() - interval '30 days'
     ) d
     where s.id = d.id;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'stage_outputs_keep200_30d'; rows_affected := v_n; return next;

  -- 4) نسخ الصفحات: آخر ٥٠ لكل صفحة، وأقدم من ٣٠ يوم بس
  if p_dry_run then
    select count(*) into v_n from (
      select id, written_at, row_number() over (partition by page_id order by written_at desc) rn
      from public.landing_page_versions
    ) x where rn > 50 and written_at < now() - interval '30 days';
  else
    delete from public.landing_page_versions v
     using (
       select id from (
         select id, written_at, row_number() over (partition by page_id order by written_at desc) rn
         from public.landing_page_versions
       ) x where rn > 50 and written_at < now() - interval '30 days'
     ) d
     where v.id = d.id;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'landing_page_versions_keep50_30d'; rows_affected := v_n; return next;

  -- 5) سلات ميتة: أقدم من ٣٠ يوم وما اتحولتش لأوردر (0259: كانت ٧ أيام)
  if p_dry_run then
    select count(*) into v_n from public.store_carts
     where last_seen_at < now() - interval '30 days' and recovered_order_id is null;
  else
    delete from public.store_carts
     where last_seen_at < now() - interval '30 days' and recovered_order_id is null;
    get diagnostics v_n = row_count;
  end if;
  step_name := 'store_carts_30d_unconverted'; rows_affected := v_n; return next;

  -- audit_log مستثنى بالتصميم: سجل أمني مايتمسحش.
end
$$;


--
-- Name: clear_product_stock_on_variant(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.clear_product_stock_on_variant() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if exists (select 1 from public.store_products p where p.id = new.product_id and p.stock is not null) then
    -- الخيارات بقت هي المصدر، فرقم المنتج بيتفرّغ. علم الدفتر مفتوح عشان الحركة
    -- ما تتكتبش مرتين: العدد الحقيقي مابيتغيّرش، هو بس بيتنقل مكانه.
    perform set_config('app.stock_ledger', 'on', true);
    update public.store_products set stock = null where id = new.product_id;
    perform set_config('app.stock_ledger', '', true);
  end if;
  return new;
end;
$$;


--
-- Name: customer_segment_members(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.customer_segment_members(p_segment uuid) RETURNS TABLE(phone text, name text, orders integer, spend numeric, last_order_at timestamp with time zone, governorate text)
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  with seg as (
    select * from customer_segments
     where id = p_segment and is_workspace_member(workspace_id)
  ),
  live as (
    select o.phone, o.name, o.governorate, o.total, o.created_at
      from landing_orders o
     where o.workspace_id = (select workspace_id from seg)
       and o.phone is not null
       and coalesce(o.status, '') <> 'cancelled'
  ),
  rolled as (
    select l.phone,
           max(l.name) as name,
           count(*)::int as orders,
           coalesce(sum(coalesce(l.total, 0)), 0)::numeric as spend,
           max(l.created_at) as last_order_at,
           (array_agg(l.governorate order by l.created_at desc))[1] as governorate
      from live l
     group by l.phone
  )
  select r.phone, r.name, r.orders, r.spend, r.last_order_at, r.governorate
    from rolled r, seg s
   where (s.min_orders is null or r.orders >= s.min_orders)
     and (s.min_spend is null or r.spend >= s.min_spend)
     and (s.governorate is null or r.governorate = s.governorate)
     and (s.last_order_days is null or r.last_order_at >= now() - make_interval(days => s.last_order_days))
   order by r.spend desc, r.orders desc;
$$;


--
-- Name: default_org_settings(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.default_org_settings() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
begin
  insert into public.organization_settings (organization_id) values (new.id)
  on conflict (organization_id) do nothing;
  return new;
end;
$$;


--
-- Name: default_org_usage(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.default_org_usage() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
begin
  insert into public.organization_usage (organization_id) values (new.id)
  on conflict (organization_id) do nothing;
  return new;
end;
$$;


--
-- Name: delete_my_account(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_my_account() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'auth', 'pg_temp'
    AS $$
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

  -- The names on the closed spaces. The rows stay (an invoice that names a shop must keep naming the shop it
  -- was billed by), but the person's own name and address stop being on them: a closed account that leaves
  -- «شركة محمد» on a public storefront has not closed anything.
  update public.workspaces
     set name = 'workspace-closed-' || id::text, updated_at = now()
   where id = any(v_spaces);

  update public.organizations o
     set name = 'org-closed-' || o.id::text, updated_at = now()
   where o.id in (select w.organization_id from public.workspaces w where w.id = any(v_spaces) and w.organization_id is not null);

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
$$;


--
-- Name: FUNCTION delete_my_account(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.delete_my_account() IS 'يقفل الحساب ويعمّي هويته: إيميل ميت، هاش فاضي، identities نضيفة، اسم المساحة والمؤسسة مُعمّى — والأوردرات والفواتير بتفضل.';


--
-- Name: fail_abandoned_runs(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fail_abandoned_runs(p_minutes integer DEFAULT 30) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  n int := 0;
begin
  with stale as (
    select r.id,
           (select s.stage_no from public.run_stages s
             where s.run_id = r.id and s.status in ('pending', 'running')
             order by s.stage_no limit 1) as stuck_stage
      from public.runs r
     where r.deleted_at is null
       and r.status in ('running', 'stalled')
       and coalesce(r.started_at, r.created_at) < now() - make_interval(mins => p_minutes)
       -- no stage moved inside the window either
       and not exists (
         select 1 from public.run_stages s
          where s.run_id = r.id
            and coalesce(s.started_at, s.finished_at) > now() - make_interval(mins => p_minutes)
       )
  )
  update public.runs r
     set status = 'failed',
         finished_at = now(),
         updated_at = now(),
         last_error = case
           when stale.stuck_stage is null then 'الرن وقف من غير ما حد يكمّله — مفيش مرحلة اتقدّمت.'
           else 'الرن وقف عند المرحلة ' || stale.stuck_stage || ' من غير ما حد يكمّله.'
         end
    from stale
   where r.id = stale.id;
  get diagnostics n = row_count;
  return n;
end $$;


--
-- Name: fill_stock_movement_product(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fill_stock_movement_product() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.product_id is null and new.variant_id is not null then
    select v.product_id into new.product_id
      from public.store_variants v
     where v.id = new.variant_id;
  end if;
  return new;
end;
$$;


--
-- Name: forbid_audit_mutation(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.forbid_audit_mutation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
                                                                                                                                                                                                                                                                                                                                                                                                          begin raise exception 'audit_log is append-only'; end $$;


--
-- Name: forbid_history_mutation(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.forbid_history_mutation() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
                                                                                                                                                                                                                                                                                                                                                                                                          begin raise exception 'brand_brain_versions is append-only'; end $$;


--
-- Name: guard_brand_brain_field_key(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_brand_brain_field_key() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_exists boolean;
  v_suggestion text;
begin
  select exists (
    select 1 from brand_brain_field_defs d
    where d.section_key = new.section_key and d.field_key = new.field_key
  ) into v_exists;

  if v_exists then
    return new;
  end if;

  -- The same field_key under another section is the most likely mistake, and it is the
  -- one that actually happened: market.sophistication instead of audience.sophistication.
  select d.section_key || '.' || d.field_key into v_suggestion
  from brand_brain_field_defs d
  where d.field_key = new.field_key
  order by d.section_key
  limit 1;

  if v_suggestion is null then
    raise exception 'unknown_brand_brain_field: %.% — المفتاح مش في كتالوج الحقول، ومفيش مفتاح قريب بنفس الاسم',
      new.section_key, new.field_key;
  end if;

  raise exception 'unknown_brand_brain_field: %.% — أقرب مفتاح في الكتالوج: %',
    new.section_key, new.field_key, v_suggestion;
end $$;


--
-- Name: guard_landing_page_options(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_landing_page_options() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare
  old_currency text := old.body -> 'options' -> 'currency' #>> '{}';
  new_currency text := new.body -> 'options' -> 'currency' #>> '{}';
  old_pixels   jsonb := old.body -> 'options' -> 'pixels';
  new_pixels   jsonb := new.body -> 'options' -> 'pixels';
begin
  if old_currency is distinct from new_currency or old_pixels is distinct from new_pixels then
    if auth.uid() is not null and not public.is_workspace_owner(new.workspace_id) then
      raise exception 'store_settings_owner_only'
        using errcode = '42501',
              hint = 'إعدادات المتجر (البيكسل والعملة) للمالك بس — المحرر بيعدّل محتوى الصفحة والشحن.';
    end if;
  end if;
  return new;
end;
$$;


--
-- Name: FUNCTION guard_landing_page_options(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.guard_landing_page_options() IS 'بيمنع تغيير landing_pages.body.options.currency/pixels من غير المالك — الراوتات ممكن تتنسى، الجدول لأ.';


--
-- Name: guard_membership_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_membership_update() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  -- مساحة مقفولة: مفيش «آخر مالك» تتحميه. مسار إقفال الحساب بيقفل المساحة الأول وبعدين بيشيل العضويات.
  if exists (select 1 from public.workspaces w where w.id = old.workspace_id and w.deleted_at is not null) then
    return new;
  end if;

  if new.workspace_id <> old.workspace_id or new.user_id <> old.user_id then
    raise exception 'membership_identity_is_immutable';
  end if;

  if old.role = 'owner'
     and (new.role <> 'owner' or new.deleted_at is not null)
     and (select count(*) from public.memberships
           where workspace_id = old.workspace_id and role = 'owner' and deleted_at is null) <= 1 then
    raise exception 'last_owner_cannot_be_removed';
  end if;

  return new;
end
$$;


--
-- Name: guard_order_immutable_columns(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_order_immutable_columns() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'order_tenant_immutable: workspace_id ممنوع يتغيّر'
      using errcode = '42501';
  end if;

  -- service role / webhooks (مفيش مستخدم) بتعدي
  if auth.uid() is null then
    return new;
  end if;

  if public.is_workspace_editor(old.workspace_id) then
    return new;
  end if;

  if new.name        is distinct from old.name
     or new.phone       is distinct from old.phone
     or new.address     is distinct from old.address
     or new.governorate is distinct from old.governorate then
    raise exception 'order_pii_editor_only: بيانات العميل (الاسم · التليفون · العنوان · المحافظة) للإديتور بس'
      using errcode = '42501';
  end if;

  return new;
end
$$;


--
-- Name: guard_order_item_tenant(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_order_item_tenant() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_ws uuid;
begin
  if new.order_id is null then
    return new;  -- مسموح: العمود NOT NULL أصلاً، بس منكسرش لو اتغيّر
  end if;

  select o.workspace_id into v_ws from public.landing_orders o where o.id = new.order_id;

  if v_ws is null then
    return new;  -- الأوردر مش موجود: الـFK هيمسكه
  end if;

  if new.workspace_id is distinct from v_ws then
    raise exception 'order_item_workspace_mismatch: البند لازم يكون في مساحة الأوردر (%)', v_ws
      using errcode = '42501';
  end if;

  return new;
end;
$$;


--
-- Name: guard_order_money_columns(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_order_money_columns() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  -- service role / webhooks (مفيش مستخدم) بتعدي
  if auth.uid() is null then
    return new;
  end if;

  if public.is_workspace_editor(old.workspace_id) then
    return new;
  end if;

  if new.total          is distinct from old.total
     or new.shipping       is distinct from old.shipping
     or new.cod_collected  is distinct from old.cod_collected
     or new.payment_status is distinct from old.payment_status
     or new.quantity       is distinct from old.quantity
     or new.unit_price     is distinct from old.unit_price then
    raise exception 'تعديل الأعمدة المالية مسموح للإديتور بس (الإجمالي · الشحن · التحصيل · حالة الدفع · الكمية · سعر الوحدة)'
      using errcode = '42501';
  end if;

  return new;
end;
$$;


--
-- Name: guard_order_status_transition(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_order_status_transition() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  allowed text[];
begin
  if new.status is not distinct from old.status then return new; end if;
  -- صف بحالة قديمة (عربي أو إنجليزي قديم) بنسيبه يتحرك لحد ما يتظبط، بدل ما نقفل عليه.
  if old.status not in ('new','confirmed','preparing','awaiting_shipment','shipped','delivered',
                        'cancelled','shipment_returned','return_requested','returning','returned') then
    return new;
  end if;

  allowed := case old.status
    when 'new'               then array['confirmed','preparing','shipped','cancelled']
    when 'confirmed'         then array['preparing','awaiting_shipment','shipped','cancelled']
    when 'preparing'         then array['awaiting_shipment','shipped','cancelled']
    when 'awaiting_shipment' then array['shipped','shipment_returned','cancelled']
    when 'shipped'           then array['delivered','shipment_returned','return_requested','cancelled']
    when 'shipment_returned' then array['shipped','returned']
    when 'return_requested'  then array['returning','delivered']
    when 'returning'         then array['returned']
    when 'delivered'         then array['returned']
    else array[]::text[]
  end;

  if not (new.status = any (allowed)) then
    raise exception 'order_status_transition_not_allowed' using errcode = '23514',
      hint = format('مش مسموح تروح من «%s» لـ«%s».', old.status, new.status);
  end if;

  -- الفلوس اللي دخلت مالهاش طريق اسمه «إلغاء»: ليها طريق اسمه استرداد.
  if new.status = 'cancelled' and coalesce(new.cod_collected, 0) > 0 then
    raise exception 'order_cancel_with_collection' using errcode = '23514',
      hint = 'الأوردر ده عليه مبلغ محصّل — استخدم المرتجع عشان الفلوس ترجع صح.';
  end if;

  return new;
end;
$$;


--
-- Name: guard_product_stock(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_product_stock() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.stock is not null
     and exists (select 1 from public.store_variants v where v.product_id = new.id) then
    raise exception 'product_stock_owned_by_variants: % — المنتج ده بيتحرك من خياراته', coalesce(new.name, new.id::text)
      using errcode = '23514',
            hint = 'عدّلي كمية الخيار نفسه. رقم المنتج مجموع للعرض بس، والكتابة فيه مش بتغيّر اللي بيتباع.';
  end if;
  return new;
end;
$$;


--
-- Name: guard_proposal_field(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_proposal_field() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not exists (
    select 1 from brand_brain_field_defs d
    where d.section_key || '.' || d.field_key = new.field
  ) then
    raise exception 'unknown_brand_brain_field:%', new.field;
  end if;
  return new;
end $$;


--
-- Name: guard_refund_cap(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_refund_cap() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_order landing_orders;
  v_cap numeric;
  v_others numeric;
begin
  if new.status <> 'refunded' then return new; end if;

  select * into v_order from public.landing_orders where id = new.order_id;
  if not found then return new; end if;

  v_cap := coalesce(
    v_order.cod_collected,
    case when v_order.status = 'delivered' then v_order.total else 0 end,
    0
  );

  -- المردود على نفس الأوردر من مرتجعات تانية (الصف ده مستثنى: مبلغه الجديد هو اللي بنحسبه).
  select coalesce(sum(r.amount), 0) into v_others
    from public.store_returns r
   where r.order_id = new.order_id
     and r.status = 'refunded'
     and r.id is distinct from new.id;

  if coalesce(new.amount, 0) > v_cap - v_others then
    raise exception 'refund_exceeds_cap' using errcode = '23514',
      hint = format('المتاح للرد على الأوردر ده %s والمطلوب %s (المحصّل %s، مردود قبله %s).',
                    greatest(0, v_cap - v_others), coalesce(new.amount, 0), v_cap, v_others);
  end if;

  return new;
end;
$$;


--
-- Name: guard_return_needs_real_order(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_return_needs_real_order() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if tg_op = 'UPDATE'
     and old.status in ('received', 'refunded')
     and new.status in ('received', 'refunded') then
    return new;
  end if;

  if new.status in ('received', 'refunded')
     and exists (select 1 from public.landing_orders o
                  where o.id = new.order_id and o.status = 'new') then
    raise exception 'return_on_new_order'
      using errcode = '23514',
        hint = 'الأوردر لسه جديد — مينفعش يتسجل عليه مرتجع مستلم أو مردود قبل ما يتحوّل لـمؤكد/متسلّم.';
  end if;

  -- BEFORE trigger: لازم NEW، مش NULL — NULL بيلغي العملية بصمت
  return new;
end
$$;


--
-- Name: guard_return_order_status(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_return_order_status() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_status text;
begin
  select status into v_status from public.landing_orders where id = new.order_id;
  if v_status = 'cancelled' then
    raise exception 'return_on_cancelled_order' using errcode = '23514',
      hint = 'الأوردر ده ملغي — مفيش بضاعة اتسلّمت ترجع.';
  end if;
  return new;
end;
$$;


--
-- Name: guard_run_stage_transition(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_run_stage_transition() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'pending'    and new.status in ('running','stale')) or
      (old.status = 'running'    and new.status in ('done','rejected','flagged')) or
      (old.status = 'done'       and new.status in ('stale','rejected')) or
      (old.status = 'rejected'   and new.status in ('running','needs_user','pending')) or
      (old.status = 'flagged'    and new.status = 'running') or
      (old.status = 'needs_user' and new.status in ('running','pending')) or
      (old.status = 'stale'      and new.status = 'running')
    ) then
      raise exception 'invalid_stage_transition:%->%', old.status, new.status;
    end if;
  end if;
  if new.status = 'running' then
    new.started_at := coalesce(new.started_at, now());
    new.rounds := least(old.rounds + 1, 2);
  end if;
  if new.status in ('done','rejected','flagged','needs_user') then
    new.finished_at := coalesce(new.finished_at, now());
  end if;
  new.updated_at := now();
  return new;
end $$;


--
-- Name: guard_run_transition(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_run_transition() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if old.status is distinct from new.status then
    if not (
      (old.status = 'queued'          and new.status in ('running','canceled','failed')) or
      (old.status = 'running'         and new.status in ('paused_approval','paused_quota','done','failed','canceled','stalled')) or
      (old.status = 'paused_approval' and new.status in ('running','paused_quota','canceled','failed','stalled')) or
      (old.status = 'paused_quota'    and new.status in ('running','canceled','failed','stalled')) or
      (old.status = 'done'            and new.status in ('running','failed')) or
      (old.status = 'stalled'         and new.status in ('queued','running','canceled','failed')) or
      (old.status in ('failed','canceled') and new.status = 'queued')
    ) then
      raise exception 'invalid_run_transition:%->%', old.status, new.status;
    end if;
  end if;
  if new.status = 'running' and new.started_at is null then new.started_at := now(); end if;
  if new.status in ('done','failed','canceled','stalled') then new.finished_at := coalesce(new.finished_at, now()); end if;
  new.updated_at := now();
  return new;
end $$;


--
-- Name: guard_variant_delete(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_variant_delete() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_lines integer;
  v_moves integer;
begin
  select count(*) into v_lines from public.landing_order_items where variant_id = old.id;
  select count(*) into v_moves from public.stock_movements where variant_id = old.id;

  if v_lines > 0 or v_moves > 0 then
    raise exception 'variant_in_use: % — سطور أوردر: %، حركات مخزون: %. عطّله (active = false) بدل ما تمسحه',
      old.label, v_lines, v_moves
      using errcode = '23503',
            hint = 'التعطيل بيخفيه من المتجر ومابيلمسش تاريخ الأوردرات.';
  end if;

  return old;
end;
$$;


--
-- Name: guard_workspace_invite_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guard_workspace_invite_update() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'invite_workspace_immutable';
  end if;
  if new.token is distinct from old.token then
    raise exception 'invite_token_immutable';
  end if;
  if new.email is distinct from old.email then
    raise exception 'invite_email_immutable';
  end if;
  if new.role is distinct from old.role then
    raise exception 'invite_role_immutable';
  end if;
  if new.invited_by is distinct from old.invited_by then
    raise exception 'invite_inviter_immutable';
  end if;
  if new.expires_at < old.expires_at then
    raise exception 'invite_expiry_cannot_shrink';
  end if;
  if new.status is distinct from old.status then
    if not (old.status = 'pending' and new.status in ('accepted', 'revoked')) then
      raise exception 'invite_status_transition_invalid';
    end if;
  end if;
  return new;
end $$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare org uuid; ws uuid;
begin
  insert into organizations (name, owner_id, created_by) values (coalesce(split_part(new.email,'@',1),'مؤسسة'), new.id, new.id) returning id into org;
  insert into org_members (organization_id, user_id, role_key, created_by) values (org, new.id, 'organization_owner', new.id);
  insert into workspaces (name, owner_id, organization_id, created_by) values (coalesce(split_part(new.email,'@',1),'مساحة عمل'), new.id, org, new.id) returning id into ws;
  insert into memberships (workspace_id, user_id, role, organization_id, created_by) values (ws, new.id, 'owner', org, new.id);
  insert into settings (workspace_id, organization_id, key, value, created_by) values
    (ws, org, 'qa.pass_threshold', '{"value":85}'::jsonb, new.id),
    (ws, org, 'qa.max_rounds', '{"value":2}'::jsonb, new.id),
    (ws, org, 'qa.dimensions', '{"value":["research_accuracy","evidence","logic","brand_fit","audience_fit","business_impact","originality","consistency","conversion_likelihood","compliance"]}'::jsonb, new.id),
    (ws, org, 'decision.min_confidence', '{"value":70}'::jsonb, new.id),
    (ws, org, 'brand_brain.completeness_target', '{"value":70}'::jsonb, new.id),
    (ws, org, 'product.name', '{"value":"Mahgoub Marketing Agents"}'::jsonb, new.id);
  return new;
end $$;


--
-- Name: has_permission(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.has_permission(p_org uuid, p_permission text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from org_members m
    join role_permissions rp on rp.role_key = m.role_key
    where m.organization_id = p_org and m.user_id = auth.uid() and m.deleted_at is null
      and rp.permission_key = p_permission
  );
$$;


--
-- Name: is_org_member(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_org_member(p_org uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from org_members m where m.organization_id = p_org and m.user_id = auth.uid() and m.deleted_at is null);
$$;


--
-- Name: is_platform_admin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_platform_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.org_members m
    where m.user_id = auth.uid()
      and m.deleted_at is null
      and m.role_key in ('platform_admin', 'super_admin')
  );
$$;


--
-- Name: is_workspace_editor(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_workspace_editor(p_workspace uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
                                                                                                                                                                                                                                                                                select exists (select 1 from memberships m where m.workspace_id = p_workspace and m.user_id = auth.uid() and m.role in ('owner','editor') and m.deleted_at is null);
                                                                                                                                                                                                                                                                                $$;


--
-- Name: is_workspace_member(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_workspace_member(p_workspace uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
                                                                                                                                                                                                                                                                              select exists (select 1 from memberships m where m.workspace_id = p_workspace and m.user_id = auth.uid() and m.deleted_at is null);
                                                                                                                                                                                                                                                                              $$;


--
-- Name: is_workspace_owner(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_workspace_owner(p_workspace uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.memberships m
     where m.workspace_id = p_workspace and m.user_id = auth.uid()
       and m.role = 'owner' and m.deleted_at is null
  )
$$;


--
-- Name: landing_orders_set_no(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.landing_orders_set_no() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.order_no is null and new.workspace_id is not null then
    new.order_no := public.next_order_no(new.workspace_id);
  end if;
  return new;
end;
$$;


--
-- Name: landing_page_belongs(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.landing_page_belongs(p_page uuid, p_ws uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (select 1 from public.landing_pages lp where lp.id = p_page and lp.workspace_id = p_ws);
$$;


--
-- Name: landing_pages_slug_sync(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.landing_pages_slug_sync() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  -- الجسم هو المصدر: أي كتابة للجسم بتحدّث العمود. لو الجسم مبقاش فيه رابط، العمود بيفضل زي ما
  -- هو بدل ما يتمسح — الرابط اللي اتعرف مرة مينفعش يضيع من كتبة ناقصة.
  if new.body ? 'slug' and nullif(btrim(new.body->>'slug'), '') is not null then
    new.slug := btrim(new.body->>'slug');
  end if;
  return new;
end $$;


--
-- Name: my_sessions(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.my_sessions() RETURNS TABLE(session_id uuid, started_at timestamp with time zone, last_seen_at timestamp with time zone, user_agent text, ip text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public', 'auth', 'pg_temp'
    AS $$
  select s.id, s.created_at, s.updated_at, s.user_agent::text, s.ip::text
    from auth.sessions s
   where s.user_id = auth.uid()
   order by s.updated_at desc nulls last
   limit 50;
$$;


--
-- Name: FUNCTION my_sessions(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.my_sessions() IS 'جلسات اللي داخل بس — من auth.sessions، ومن غير أي مفتاح خدمة في التطبيق.';


--
-- Name: next_order_no(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.next_order_no(p_ws uuid) RETURNS bigint
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  insert into public.order_counters (workspace_id, next_no) values (p_ws, 1)
  on conflict (workspace_id) do update set next_no = public.order_counters.next_no + 1
  returning next_no;
$$;


--
-- Name: normalized_phone(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.normalized_phone(raw text) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$
  select public.phone_key(raw);
$$;


--
-- Name: notify_new_order(uuid, text, text, bigint, numeric); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.notify_new_order(p_ws uuid, p_title text, p_body text, p_order_no bigint DEFAULT NULL::bigint, p_total numeric DEFAULT NULL::numeric) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_org uuid;
  v_ok boolean;
  v_id uuid;
  v_order_no bigint;
  v_name text;
  v_gov text;
  v_total_db integer;
  v_total numeric;
  v_tot text;
  v_no text;
begin
  select organization_id,
         exists (select 1 from public.landing_pages p where p.workspace_id = p_ws and p.body->>'slug' is not null)
    into v_org, v_ok
    from public.workspaces where id = p_ws;

  if v_org is null or v_ok is not true then
    return null;
  end if;

  if p_order_no is not null then
    select o.order_no, o.name, o.governorate, o.total
      into v_order_no, v_name, v_gov, v_total_db
      from public.landing_orders o
     where o.workspace_id = p_ws and o.order_no = p_order_no
     limit 1;
  else
    -- المسار لسه بيبعت ٣ أرجامنت: نجيب أحدث أوردر في المساحة بدل ما ناخد نص من العميل
    select o.order_no, o.name, o.governorate, o.total
      into v_order_no, v_name, v_gov, v_total_db
      from public.landing_orders o
     where o.workspace_id = p_ws
       and o.created_at > now() - interval '30 minutes'
     order by o.created_at desc
     limit 1;
  end if;

  v_total := coalesce(v_total_db::numeric, p_total, 0);
  v_tot := case when v_total = round(v_total)
                then round(v_total)::text
                else to_char(round(v_total, 2), 'FM999999999990.00') end;
  v_no := v_order_no::text;

  insert into public.notifications (workspace_id, organization_id, project_id, user_id, channel, event, title, body, status)
  values (
    p_ws, v_org, null, null, 'in_app', 'new_order',
    left(format('أوردر جديد — %s · %s · %s ج',
                left(coalesce(nullif(btrim(v_name), ''), 'عميل'), 60),
                left(coalesce(nullif(btrim(v_gov), ''), 'محافظة مش مسجّلة'), 40),
                v_tot), 200),
    left(case when v_no is null
              then format('الإجمالي %s ج · الدفع عند الاستلام', v_tot)
              else format('أوردر %s · الإجمالي %s ج · الدفع عند الاستلام', v_no, v_tot) end, 500),
    'pending'
  )
  returning id into v_id;

  return v_id;
end;
$$;


--
-- Name: order_email(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.order_email(p_order uuid) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare
  v_ws uuid;
  v_email text;
begin
  select o.workspace_id into v_ws from public.landing_orders o where o.id = p_order;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  if not public.is_workspace_editor(v_ws) then
    raise exception 'not_allowed' using errcode = '42501',
      hint = 'الإيميل للمحرر وأعلى.';
  end if;

  select oc.email into v_email from public.order_contacts oc where oc.order_id = p_order;
  return v_email;
end
$$;


--
-- Name: order_has_product(uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.order_has_product(p_order uuid, p_ws uuid, p_product uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1
      from public.landing_orders o
     where o.id = p_order
       and o.workspace_id = p_ws
       and (
         o.product_id = p_product
         or exists (
           select 1 from public.landing_order_items li
            where li.order_id = o.id and li.product_id = p_product
         )
       )
  )
$$;


--
-- Name: order_item_stock_apply(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.order_item_stock_apply() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if current_setting('app.skip_item_stock', true) = 'on' then
    return new;
  end if;

  if exists (select 1 from public.landing_orders o where o.id = new.order_id and o.product_id is not null) then
    return new;
  end if;
  perform public.stock_take(new.workspace_id, new.product_id, new.variant_id, new.qty, new.order_id);
  return new;
end;
$$;


--
-- Name: order_items_stock_reverse(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.order_items_stock_reverse() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare item record; v_taken integer;
begin
  -- تحديث الستوك جوه الدالة دي لازم يفتح علم الدفتر، وإلا تريجر الدفتر بيكتب حركة
  -- `adjustment` زيادة مع كل إرجاع — نفس الدرس اللي في stock_take.
  perform set_config('app.stock_ledger', 'on', true);
  if new.status not in ('cancelled', 'returned') then return new; end if;
  if old.status in ('cancelled', 'returned') then return new; end if;
  -- The order row's own reversal owns an order that names a product; the lines own the rest. Same rule
  -- as the take, so cancelling cannot put the count back twice.
  if new.product_id is not null then return new; end if;

  for item in select * from public.landing_order_items where order_id = new.id loop
    select coalesce(sum(delta), 0) into v_taken
      from public.stock_movements
     where ref_order_id = new.id
       and reason in ('sale', 'oversold')
       -- 0202: المطابقة كانت بالـvariant_id وproduct_id مع بعض، وأي سطر بييجي بخيار بياخد
       -- حركة مسجّلة بالـvariant_id بس (product_id فيها null) — فالمرتجع ماكانش بيلاقيها
       -- والمخزون يفضل مخصوم للأبد. المطابقة بقت: الخيار لو موجود، وإلا المنتج.
       and case when item.variant_id is not null then variant_id = item.variant_id
                else product_id is not distinct from item.product_id end;
    if v_taken >= 0 then continue; end if;

    if item.variant_id is not null then
      update public.store_variants set stock = coalesce(stock, 0) - v_taken where id = item.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (new.workspace_id, item.variant_id, -v_taken, new.status, new.id);
    elsif item.product_id is not null then
      update public.store_products set stock = coalesce(stock, 0) - v_taken where id = item.product_id;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (new.workspace_id, item.product_id, -v_taken, new.status, new.id);
    end if;
  end loop;
  return new;
end;
$$;


--
-- Name: order_place(jsonb, integer, integer, interval); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.order_place(p_row jsonb, p_phone_limit integer DEFAULT 6, p_ip_limit integer DEFAULT 10, p_window interval DEFAULT '01:00:00'::interval) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  return public.order_place(p_row, '[]'::jsonb, p_phone_limit, p_ip_limit, p_window);
end;
$$;


--
-- Name: FUNCTION order_place(p_row jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.order_place(p_row jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) IS 'Wrapper للتوقيع القديم: بينادي النسخة اللي بتاخد سطور بـ[]. بيتشال بعد ما كل الراوتات تتحدّث.';


--
-- Name: order_place(jsonb, jsonb, integer, integer, interval); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer DEFAULT 6, p_ip_limit integer DEFAULT 10, p_window interval DEFAULT '01:00:00'::interval) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  v_row         public.landing_orders;
  v_ws          uuid;
  v_phone       text;
  v_ip          text;
  v_phone_count integer;
  v_ip_count    integer;
  v_ws_count    integer;
  v_id          uuid;
  v_dup         uuid;
  v_cols        text;
  v_vals        text;
  v_line        jsonb;
  v_idx         integer := 0;
  v_lines       integer := 0;
  v_priv        boolean;
  v_no          bigint;
  v_body        jsonb;
  v_listed      numeric[];
  v_unit        numeric;
  v_qty         integer;
  v_goods       numeric;
  v_land_rate   numeric;
  v_store_rate  numeric;
  v_fee         numeric;
  v_disc        numeric;
  v_free_over   numeric;
  v_ship        numeric;
  v_expected    numeric;
  v_price_ok    boolean := false;
begin
  -- 0210: الحدود بيبعتها اللي بينادي — فأي رقم أكبر من المسموح بيتقصّر هنا،
  -- وأي نافذة أطول من ساعة بتتقصّر لساعة. القيم الافتراضية زي ما هي.
  p_phone_limit := least(greatest(coalesce(p_phone_limit, 6), 1), 6);
  p_ip_limit    := least(greatest(coalesce(p_ip_limit, 10), 1), 10);
  p_window      := least(coalesce(p_window, '01:00:00'::interval), '01:00:00'::interval);
  v_row   := jsonb_populate_record(null::public.landing_orders, p_row);
  -- 0197: `status` و`payment_status` عمودين NOT NULL ولهم default في الجدول، لكن
  -- jsonb_populate_record بيرجّع null لما الراوت مايبعتهومش، والتحقق تحت بيرفض الطلب.
  -- مسارات المتجر (`store/order`, `store/cart-order`) مابتبعتهمش — فكل أوردر متجر كان بيفشل.
  -- القيمة هنا هي نفس default العمود بالحرف، فمفيش سلوك جديد بيتفتح.
  v_row.status         := coalesce(v_row.status, 'new');
  v_row.payment_status := coalesce(v_row.payment_status, 'unpaid');

  v_ws    := v_row.workspace_id;
  v_phone := nullif(btrim(coalesce(v_row.phone, '')), '');
  -- 0286: الـIP بيتقرا من هيدرز الريكوست اللي PostgREST بيحطها، مش من جسم الطلب.
  -- الدالة مسموحة لـanon مباشرة، فأي حد كان بيبعت p_row.ip ويغيّره كل مرة وبيتخطى الحد.
  -- لو مفيش هيدر (نداء داخلي) v_ip بيفضل null وحد الـIP بيتخطى — الحد العام للمساحة هو اللي بيحمي.
  v_ip    := nullif(btrim(split_part(coalesce(
               (nullif(current_setting('request.headers', true), '')::jsonb) ->> 'cf-connecting-ip',
               (nullif(current_setting('request.headers', true), '')::jsonb) ->> 'x-forwarded-for',
               ''
             ), ',', 1)), '');

  if v_ws is null then
    return jsonb_build_object('ok', false, 'code', 'missing_workspace');
  end if;

  -- مين اللي بينادي؟ service_role، أو إديتور على المساحة دي. غير كده = مسار الزائر.
  v_priv := (current_setting('role', true) = 'service_role')
            or (auth.uid() is not null and public.is_workspace_editor(v_ws));

  -- الزائر ممنوح له execute، والدالة security definer — يعني بتتخطى RLS.
  -- فشروط سياسة landing_orders_public_insert بتتفرض هنا بالحرف، وإلا الـanon يقدر
  -- يكتب status='delivered' أو payment_status='paid' أو total سالب.
  if not v_priv then
    if v_row.landing_id is null or not public.landing_page_belongs(v_row.landing_id, v_ws) then
      raise exception 'order_place_forbidden: landing_id' using errcode = '42501';
    end if;
    if v_row.product_id is not null and not public.product_belongs(v_row.product_id, v_ws) then
      raise exception 'order_place_forbidden: product_id' using errcode = '42501';
    end if;
    if v_row.status not in ('new', 'pending') then
      raise exception 'order_place_forbidden: status' using errcode = '42501';
    end if;
    if v_row.payment_status <> 'unpaid' then
      raise exception 'order_place_forbidden: payment_status' using errcode = '42501';
    end if;
    -- صفر أو سالب مرفوض
    if v_row.total is null or v_row.total <= 0 then
      raise exception 'order_place_forbidden: nonpositive_total' using errcode = '42501';
    end if;

    v_qty := coalesce(v_row.quantity, 1);
    if v_qty < 1 or v_qty > 99 then
      raise exception 'order_place_forbidden: quantity' using errcode = '42501';
    end if;

    -- أسعار الصفحة (لاندنج) وأسعار المنتج/الخيار (متجر)
    select body into v_body from public.landing_pages where id = v_row.landing_id;
    if v_body is null then
      raise exception 'order_place_price_mismatch: landing_page_not_found' using errcode = '42501';
    end if;

    select coalesce(array_agg(p) filter (where p > 0), '{}')
      into v_listed
      from (
        select nullif(v_body->'facts'->>'price', '')::numeric as p
        union all
        select nullif(b->>'price', '')::numeric
          from jsonb_array_elements(coalesce(v_body->'facts'->'bundles', '[]'::jsonb)) as b
      ) s;

    v_unit := v_row.unit_price;

    -- 0200: مسار السلة (`cart-order`) مابيبعتش `product_id` ولا `variant_id` على مستوى الأوردر،
    -- فالسعر مايتحققش من الأوردر خالص — وسلة بسطر واحد كانت بتفشل بـunit_price_not_listed.
    -- لو الأوردر مالوش منتج/خيار وفيه سطور، السعر بيتحقق من السطور (نفس منطق 0199).
    if v_unit is null or v_unit <= 0
       or (v_row.product_id is null and v_row.variant_id is null
           and p_lines is not null and jsonb_typeof(p_lines) = 'array'
           and jsonb_array_length(p_lines) > 0) then
      -- 0199: سلة بأكتر من سطر — `cart-order` بيبعت `unit_price = null` عن قصد (مفيش سعر واحد
      -- للأوردر كله). البضاعة بتتحسب من السطور، وكل سطر بيتحقق سعره لوحده.
      if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
        raise exception 'order_place_price_mismatch: unit_price' using errcode = '42501';
      end if;

      v_goods := 0;
      for v_line in select * from jsonb_array_elements(p_lines) loop
        v_unit := nullif(v_line->>'unit_price', '')::numeric;
        v_qty  := coalesce(nullif(v_line->>'qty', '')::int, 0);
        if v_unit is null or v_unit <= 0 then
          raise exception 'order_place_price_mismatch: lines.unit_price' using errcode = '42501';
        end if;

        v_price_ok := false;
        if v_unit = any(v_listed) then
          v_price_ok := true;
        elsif nullif(v_line->>'variant_id', '') is not null then
          select true into v_price_ok from public.store_variants sv
           where sv.id = (v_line->>'variant_id')::uuid and sv.workspace_id = v_ws and sv.price = v_unit;
        elsif nullif(v_line->>'product_id', '') is not null then
          select true into v_price_ok from public.store_products sp
           where sp.id = (v_line->>'product_id')::uuid and sp.workspace_id = v_ws
             and sp.deleted_at is null
             and coalesce(least(coalesce(sp.displayed_price, sp.sale_price), sp.price),
                          coalesce(sp.displayed_price, sp.sale_price), sp.price) = v_unit;
        end if;
        if v_price_ok is not true then
          raise exception 'order_place_price_mismatch: lines.unit_price_not_listed' using errcode = '42501';
        end if;

        v_goods := v_goods + v_unit * v_qty;
      end loop;
      v_qty := coalesce(v_row.quantity, 1);
    else
      -- 0199: السعر اللي المتجر بيبيعه فعلًا هو `shownPrice` (displayed → sale → list، والأقل
      -- من الاتنين). المقارنة القديمة كانت `coalesce(sale_price, price)`، فمنتج `sale_price`
      -- بتاعه أعلى من `price` (زي 649/699) كان بيترفض — وهو نفس الرقم اللي الصفحة بتعرضه.
      v_price_ok := false;
      if v_unit = any(v_listed) then
        v_price_ok := true;
      elsif v_row.variant_id is not null then
        select true into v_price_ok from public.store_variants
         where id = v_row.variant_id and workspace_id = v_ws and price = v_unit;
      elsif v_row.product_id is not null then
        select true into v_price_ok from public.store_products
         where id = v_row.product_id and workspace_id = v_ws
           and deleted_at is null
           and coalesce(least(coalesce(displayed_price, sale_price), price),
                        coalesce(displayed_price, sale_price), price) = v_unit;
      end if;
      if v_price_ok is not true then
        raise exception 'order_place_price_mismatch: unit_price_not_listed' using errcode = '42501';
      end if;

      v_goods := v_unit * v_qty;
    end if;

    -- شحن نسخة الصفحة (مسار اللاندنج)
    v_land_rate := greatest(coalesce(nullif(v_body->'options'->'shipping'->>v_row.governorate, '')::numeric, 0), 0);

    -- شحن جدول الشحن (مسار المتجر): صفر بيتشال إلا لو is_free، زي rateMap
    select r.price into v_store_rate
      from public.shipping_rates r
     where r.workspace_id = v_ws and r.governorate = v_row.governorate
       and (r.price > 0 or r.is_free is true)
     limit 1;
    v_store_rate := coalesce(v_store_rate, v_land_rate);

    -- 0205: قواعد التوصيل بقت في `store_shipping_rules` (الكود اللايف بيقرا ويكتب فيها)،
    -- وبعدها `store_rules` (الخطوة القديمة، مسيبينها في السلسلة)، وبعدهم جسم الصفحة.
    -- نفس ترتيب `lib/orders/shipping.ts` بالحرف، وإلا المتجر بيحسب رسوم والأوردر يرفضها.
    select r.cod_fee, r.free_over into v_fee, v_free_over
      from public.store_shipping_rules r where r.workspace_id = v_ws;
    if v_fee is null and v_free_over is null then
      select s.cod_fee, s.free_over into v_fee, v_free_over
        from public.store_rules s where s.workspace_id = v_ws;
    end if;
    if v_fee is null then
      v_fee := greatest(coalesce(nullif(v_body->'options'->'shippingRules'->>'codFee', '')::numeric, 0), 0);
    end if;
    if v_free_over is null then
      v_free_over := nullif(v_body->'options'->'shippingRules'->>'freeOver', '')::numeric;
    end if;
    v_fee := coalesce(v_fee, 0);

    v_ship := case when v_free_over is not null and v_goods >= v_free_over then 0 else v_store_rate end;

    -- خصم بدون كوبون حقيقي = رفض
    v_disc := coalesce(v_row.discount, 0);
    if v_disc < 0 then
      raise exception 'order_place_price_mismatch: negative_discount' using errcode = '42501';
    end if;
    if v_disc > 0 then
      if not exists (select 1 from public.coupons c
                      where c.workspace_id = v_ws
                        and upper(c.code) = upper(coalesce(v_row.coupon_code, ''))) then
        raise exception 'order_place_price_mismatch: discount_without_coupon' using errcode = '42501';
      end if;
    end if;

    -- المسارين الشرعيين
    if round(v_row.total) = round(v_goods + v_land_rate)
       or round(v_row.total) = round(v_goods + v_ship + v_fee - v_disc) then
      v_price_ok := true;
    else
      raise exception 'order_place_price_mismatch: total (expected % or %)',
        round(v_goods + v_land_rate), round(v_goods + v_ship + v_fee - v_disc) using errcode = '42501';
    end if;
    -- 0272: رسوم الدفع عند الاستلام كانت بتتحسب جوه الإجمالي وما بتتسجلش في العمود.
    -- لو الإجمالي اللي الفورم بعته جواه الرسوم (المعادلة التانية) والعمود فاضي، نسجلها.
    if v_row.fee is null and v_fee > 0
       and round(v_row.total) = round(v_goods + v_ship + v_fee - v_disc) then
      p_row := p_row || jsonb_build_object('fee', v_fee);
      v_row.fee := v_fee;
    end if;
    if coalesce(v_row.quantity, 1) <= 0 then
      raise exception 'order_place_forbidden: quantity' using errcode = '42501';
    end if;
    if coalesce(v_row.cod_collected, 0) <> 0 or coalesce(v_row.ship_attempts, 0) <> 0 then
      raise exception 'order_place_forbidden: counters' using errcode = '42501';
    end if;
    if v_row.confirmed_at is not null or v_row.shipped_at is not null or v_row.delivered_at is not null
       or v_row.returned_at is not null or v_row.cancelled_at is not null or v_row.viewed_at is not null
       or v_row.spam_at is not null or v_row.waybill_no is not null or v_row.courier is not null then
      raise exception 'order_place_forbidden: admin_columns' using errcode = '42501';
    end if;
  end if;

  if v_row.name           is null then raise exception 'order_place_missing: name'           using errcode = '22004'; end if;
  if v_row.phone          is null then raise exception 'order_place_missing: phone'          using errcode = '22004'; end if;
  if v_row.governorate    is null then raise exception 'order_place_missing: governorate'    using errcode = '22004'; end if;
  if v_row.address        is null then raise exception 'order_place_missing: address'        using errcode = '22004'; end if;
  if v_row.status         is null then raise exception 'order_place_missing: status'         using errcode = '22004'; end if;
  if v_row.payment_status is null then raise exception 'order_place_missing: payment_status' using errcode = '22004'; end if;

  -- التحقق من السطور قبل أي كتابة
  if p_lines is not null and jsonb_typeof(p_lines) = 'array' then
    for v_line in select * from jsonb_array_elements(p_lines) loop
      v_idx := v_idx + 1;
      -- 0198: مسار اللاندنج مابيبعتش product_id ولا variant_id (الصفحة مش بتشاور على منتج،
      -- فالسطر بيوصف اللي اتباع بالاسم بس). الطلب كان بيرفضه، فكل أوردر لاندنج كان بيفشل.
      -- الشرط بيتفرض لما الأوردر نفسه بيشاور على منتج/خيار (= مسار المتجر) — ساعتها السطر لازم يطابقه.
      if (v_row.product_id is not null or v_row.variant_id is not null)
         and coalesce(nullif(v_line->>'product_id', ''), nullif(v_line->>'variant_id', '')) is null then
        raise exception 'order_place_missing: lines[%].product_id', v_idx - 1 using errcode = '22004';
      end if;
      if coalesce(nullif(v_line->>'qty', '')::int, 0) <= 0 then
        raise exception 'order_place_missing: lines[%].qty', v_idx - 1 using errcode = '22004';
      end if;
      if not v_priv and coalesce(nullif(v_line->>'unit_price', '')::numeric, 0) <= 0 then
        raise exception 'order_place_forbidden: lines[%].unit_price', v_idx - 1 using errcode = '42501';
      end if;
    end loop;
    v_idx := 0;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_ws::text || ':'     || coalesce(v_phone, ''), 0));
  perform pg_advisory_xact_lock(hashtextextended(v_ws::text || ':ip:' || coalesce(v_ip, '<none>'), 0));

  if v_phone is not null and p_row ? 'total' then
    select o.id into v_dup
      from public.landing_orders o
     where o.workspace_id = v_ws
       and public.phone_key(o.phone) = public.phone_key(v_phone)
       and o.status <> 'cancelled'
       and o.created_at >= now() - interval '2 minutes'
       and coalesce(o.product_id::text, '') = coalesce(nullif(p_row->>'product_id', ''), '')
       and coalesce(o.bundle, '') = coalesce(p_row->>'bundle', '')
       and o.total::numeric is not distinct from nullif(p_row->>'total', '')::numeric
     order by o.created_at desc
     limit 1;
    if v_dup is not null then
      select o.order_no into v_no from public.landing_orders o where o.id = v_dup;
      return jsonb_build_object('ok', true, 'id', v_dup, 'order_no', v_no, 'duplicate', true, 'lines', 0);
    end if;
  end if;

  -- 0286: الحد العام للمساحة (٣٠٠/ساعة) — شبكة أمان مستقلة عن أي حقل بيبعته المتصل.
  select count(*) into v_ws_count
    from public.landing_orders o
   where o.workspace_id = v_ws
     and o.created_at >= now() - interval '1 hour'
     and o.status <> 'cancelled';
  if v_ws_count >= 300 then
    insert into public.order_limit_events (workspace_id, scope, hit_count, ip, phone_key)
    values (v_ws, 'workspace', v_ws_count, v_ip, public.phone_key(v_phone));
    return jsonb_build_object('ok', false, 'code', 'too_many_orders', 'scope', 'workspace', 'count', v_ws_count);
  end if;

  if v_phone is not null then
    select count(*) into v_phone_count
      from public.landing_orders
     where workspace_id = v_ws and public.phone_key(phone) = public.phone_key(v_phone)
       and created_at >= now() - p_window and status <> 'cancelled';
    if v_phone_count >= p_phone_limit then
      insert into public.order_limit_events (workspace_id, scope, hit_count, ip, phone_key)
      values (v_ws, 'phone', v_phone_count, v_ip, public.phone_key(v_phone));
      return jsonb_build_object('ok', false, 'code', 'too_many_orders', 'scope', 'phone', 'count', v_phone_count);
    end if;
  end if;

  -- 0286: حد الـIP بيتحسب على IP حقيقي من الهيدر بس. لو مفيش IP معروف بيتخطى (الحد العام فوق هو اللي بيحمي).
  if v_ip is not null then
    select count(*) into v_ip_count
      from public.landing_orders o
      join public.order_ips oi on oi.order_id = o.id
     where o.workspace_id = v_ws
       and o.created_at >= now() - p_window and o.status <> 'cancelled'
       and oi.ip = v_ip;
    if v_ip_count >= p_ip_limit then
      insert into public.order_limit_events (workspace_id, scope, hit_count, ip, phone_key)
      values (v_ws, 'ip', v_ip_count, v_ip, public.phone_key(v_phone));
      return jsonb_build_object('ok', false, 'code', 'too_many_orders', 'scope', 'ip', 'count', v_ip_count);
    end if;
  end if;

  -- 0287: حقول مابيقررهاش المتصل. مسار الزائر بس — مسار التاجر المميّز مايتغيّرش.
  -- archived_at: عميل كان بيقدر يخفي أوردره من /orders نهائيًا (orders_page بتفلتر archived_at is null).
  -- order_no: الـtrigger بيحط الرقم بس لو null، فكان المتصل بيختار رقم أوردره.
  -- shipping/fee: كانوا بيتخزنوا زي ما اتبعتوا، والإجمالي بس هو اللي بيتحقق.
  if not v_priv then
    p_row := p_row - 'archived_at' - 'order_no';
    if v_ship is not null then
      p_row := p_row || jsonb_build_object('shipping', v_ship);
    end if;
    if v_fee is not null then
      p_row := p_row || jsonb_build_object('fee', v_fee);
    end if;
  end if;

  -- 0244: ip and ip_country no longer exist on the table; they travel to order_ips below.
  select string_agg(format('%I', k), ', '), string_agg(format('r.%I', k), ', ')
    into v_cols, v_vals
    from jsonb_object_keys(p_row) as k
   where k not in ('ip', 'ip_country', 'email');

  if v_cols is null then
    return jsonb_build_object('ok', false, 'code', 'empty_row');
  end if;

  execute format(
    'insert into public.landing_orders (%s) select %s from jsonb_populate_record(null::public.landing_orders, $1) r returning id',
    v_cols, v_vals
  ) into v_id using p_row;

  -- 0244: the address lives in its own table, editor-only, and never on the order row the browser reads.
  insert into public.order_ips (order_id, workspace_id, ip, ip_country)
  values (v_id, v_ws, v_ip, nullif(btrim(coalesce(p_row->>'ip_country', '')), ''))
  on conflict (order_id) do update
     set ip = excluded.ip, ip_country = excluded.ip_country;

  -- 0260: الإيميل ليه بيته الخاص (editor+) — وبنكتبه كمان على العمود القديم لحد 0261 (dual write).
  insert into public.order_contacts (order_id, workspace_id, email)
  values (v_id, v_ws, nullif(btrim(coalesce(p_row->>'email', '')), ''))
  on conflict (order_id) do update
     set email = excluded.email;

  -- السطور: بتتسجل. المخزون ما بيتلمسش لأوردرات اللاندنج بس (0187 + 0195).
  -- المفتاح بيتضبط فقط لما الأوردر نفسه مالوش product_id (= مسار لاندنج).
  -- أوردر المتجر (product_id مش null) → المفتاح مايتضبطش → المخزون يخصم زي ما كان.
  if p_lines is not null and jsonb_typeof(p_lines) = 'array' and jsonb_array_length(p_lines) > 0 then
    -- 0201: 0195 كانت بتضبط المفتاح لما الأوردر مالوش product_id — وده بيشمل أوردرات السلة
    -- (اللي بتشاور على المنتج في السطور بس)، فالمخزون ماكانش بيتخصم لأي سلة، ولا حتى للخيارات.
    -- الشرط الصح: أوردر لاندنج حقيقي = مفيش منتج ولا خيار في الأوردر ولا في أي سطر.
    if v_row.product_id is null and v_row.variant_id is null
       and not exists (
         select 1 from jsonb_array_elements(p_lines) l
          where coalesce(nullif(l->>'product_id', ''), nullif(l->>'variant_id', '')) is not null
       ) then
      perform set_config('app.skip_item_stock', 'on', true);
    end if;
    for v_line in select * from jsonb_array_elements(p_lines) loop
      insert into public.landing_order_items (order_id, workspace_id, product_id, variant_id, name, qty, unit_price)
      values (
        v_id,
        v_ws,
        nullif(v_line->>'product_id', '')::uuid,
        nullif(v_line->>'variant_id', '')::uuid,
        nullif(v_line->>'name', ''),
        (v_line->>'qty')::int,
        nullif(v_line->>'unit_price', '')::numeric
      );
      v_lines := v_lines + 1;
    end loop;
    perform set_config('app.skip_item_stock', '', true);
  end if;

  select o.order_no into v_no from public.landing_orders o where o.id = v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'order_no', v_no, 'lines', v_lines);
end;
$_$;


--
-- Name: FUNCTION order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) IS 'إدخال أوردر + سطوره في ترانزاكشن واحدة تحت قفلين (مساحة، رقم) و(مساحة، IP). نفس الأوردر في دقيقتين بيرجّع صفه. السطور بتتسجل من غير خصم مخزون (app.skip_item_stock). بيرجّع {ok, id, lines, duplicate?}.';


--
-- Name: order_stock_apply(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.order_stock_apply() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_old integer; v_want integer; v_applied integer;
begin
  perform set_config('app.stock_ledger', 'on', true);
  if new.variant_id is not null then
    select stock into v_old from public.store_variants
     where id = new.variant_id and workspace_id = new.workspace_id for update;
    if not found or v_old is null then return new; end if;

    v_want := -coalesce(new.quantity, 1);
    if v_old + v_want < 0 then
      v_applied := -v_old;
      update public.store_variants set stock = 0 where id = new.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.variant_id, v_applied, 'oversold', new.id);
    else
      v_applied := v_want;
      update public.store_variants set stock = v_old + v_want where id = new.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.variant_id, v_applied, 'sale', new.id);
    end if;
    return new;
  end if;

  if new.product_id is not null then
    select stock into v_old from public.store_products
     where id = new.product_id and workspace_id = new.workspace_id for update;
    if not found or v_old is null then return new; end if;

    v_want := -coalesce(new.quantity, 1);
    if v_old + v_want < 0 then
      v_applied := -v_old;
      update public.store_products set stock = 0 where id = new.product_id;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.product_id, v_applied, 'oversold', new.id);
    else
      v_applied := v_want;
      update public.store_products set stock = v_old + v_want where id = new.product_id;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.product_id, v_applied, 'sale', new.id);
    end if;
  end if;
  return new;
end;
$$;


--
-- Name: order_stock_reverse(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.order_stock_reverse() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_net integer;
  v_qty integer := coalesce(new.quantity, 1);
  v_stock integer;
  v_take integer;
  v_after integer;
begin
  perform set_config('app.stock_ledger', 'on', true);
  -- الحالة اللي معناها «البضاعة بره المحل» ولا لأ.
  if (new.status in ('cancelled','returned','shipment_returned')) = (old.status in ('cancelled','returned','shipment_returned')) then
    return new;
  end if;

  -- صافي اللي اتخصم على الأوردر ده من حركاته هو نفسه (مش من كل الأوردرات).
  select coalesce(sum(delta), 0) into v_net
    from public.stock_movements
   where ref_order_id = new.id and reason in ('sale','oversold','cancelled','returned','shipment_returned');

  if new.status in ('cancelled','returned','shipment_returned') then
    -- رجوع البضاعة: لو مفيش حاجة مخصومة أصلًا، مفيش حاجة ترجع. ده اللي بيمنع التضخّم.
    if v_net >= 0 then return new; end if;
    if new.variant_id is not null then
      update public.store_variants set stock = coalesce(stock, 0) - v_net where id = new.variant_id;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.variant_id, -v_net, new.status, new.id);
    elsif new.product_id is not null then
      update public.store_products set stock = coalesce(stock, 0) - v_net where id = new.product_id;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (new.workspace_id, new.product_id, -v_net, new.status, new.id);
    end if;
    return new;
  end if;

  -- رجوع للشحن بعد «مرتجع من الشحن»: البضاعة خرجت تاني، فلازم تتخصم تاني — وإلا المخزون بيفضل مرجّع
  -- وهي بره المحل. نفس منطق الخصم عند الإنشاء: ماينزلش تحت الصفر، والزيادة تتسجل oversold.
  if v_net < 0 then return new; end if;
  if new.variant_id is not null then
    select stock into v_stock from public.store_variants where id = new.variant_id and workspace_id = new.workspace_id for update;
    if not found or v_stock is null then return new; end if;
    v_take := least(v_stock, v_qty);
    update public.store_variants set stock = v_stock - v_take where id = new.variant_id;
    insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
    values (new.workspace_id, new.variant_id, -v_take, case when v_take < v_qty then 'oversold' else 'sale' end, new.id);
  elsif new.product_id is not null then
    select stock into v_stock from public.store_products where id = new.product_id and workspace_id = new.workspace_id for update;
    if not found or v_stock is null then return new; end if;
    v_take := least(v_stock, v_qty);
    update public.store_products set stock = v_stock - v_take where id = new.product_id;
    insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
    values (new.workspace_id, new.product_id, -v_take, case when v_take < v_qty then 'oversold' else 'sale' end, new.id);
  end if;
  return new;
end;
$$;


--
-- Name: orders_page(text, text, integer, integer, text, text, text, date, date, boolean, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.orders_page(p_tab text DEFAULT 'all'::text, p_search text DEFAULT ''::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0, p_sort text DEFAULT 'desc'::text, p_status text DEFAULT NULL::text, p_payment text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_archived boolean DEFAULT false, p_workspace_id uuid DEFAULT NULL::uuid) RETURNS json
    LANGUAGE sql STABLE
    AS $_$
  with base as (
    select
      o.id, o.workspace_id, o.order_no, o.name, o.phone, o.governorate, o.address, o.bundle,
      o.status, o.payment_status, o.payment_method, o.total, o.shipping, o.cod_collected,
      o.quantity, o.unit_price, o.discount, o.coupon_code, o.notes, o.notes_shared, o.spam_at,
      o.spam_by, o.waybill_no, o.waybill_at, o.courier, o.created_at, o.viewed_at,
      o.confirmed_at, o.shipped_at, o.delivered_at, o.returned_at, o.cancelled_at,
      o.ship_attempts, o.archived_at, o.landing_id, o.product_id, o.variant_id, o.channel,
      o.fee, o.source, o.campaign_source, o.campaign_name, o.session_source,
      o.session_seconds, o.sessions, o.first_seen_at,
      case
        when coalesce(h.delivered, 0) + coalesce(h.returned, 0) = 0 then 'new'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.7 then 'low'
        when h.delivered::numeric / (h.delivered + h.returned) >= 0.4 then 'moderate'
        else 'high'
      end as risk,
      exists (
        select 1 from blocked_phones b
        where b.workspace_id = o.workspace_id
          and normalized_phone(b.phone) = normalized_phone(o.phone)
      ) as blocked
    from landing_orders o
    left join order_phone_history h
      on h.workspace_id = o.workspace_id and public.phone_key(h.phone) = public.phone_key(o.phone)
    where case when coalesce(p_archived, false) then o.archived_at is not null else o.archived_at is null end
      and (
        p_workspace_id is null
        or (o.workspace_id = p_workspace_id and public.is_workspace_member(p_workspace_id))
      )
  ), filtered as (
    select * from base
    where (
        coalesce(p_tab, 'all') in ('', 'all')
        or (p_tab like 'status:%' and status = split_part(p_tab, ':', 2))
        or (p_tab like 'payment:%' and payment_status = split_part(p_tab, ':', 2))
        or (p_tab = 'risk:moderate' and risk = 'moderate')
        or (p_tab = 'risk:high' and risk = 'high')
      )
      and (p_status is null or status = p_status)
      and (p_payment is null or payment_status = p_payment)
      and (p_from is null or created_at >= (p_from::timestamp at time zone 'Africa/Cairo'))
      and (p_to is null or created_at < ((p_to + 1)::timestamp at time zone 'Africa/Cairo'))
  ), typed as (
    select btrim(coalesce(p_search, '')) as raw
  ), searched as (
    select f.* from filtered f, typed t
    where t.raw = ''
      or (
        case
          when t.raw ~ '^#?[0-9]{1,9}$'
            then f.order_no = regexp_replace(t.raw, '[^0-9]', '', 'g')::bigint
          else
            f.name ilike '%' || t.raw || '%'
            or f.phone ilike '%' || t.raw || '%'
            or f.address ilike '%' || t.raw || '%'
            or coalesce(f.bundle, '') ilike '%' || t.raw || '%'
        end
      )
  )
  select json_build_object(
    'total', (select count(*) from searched),
    'rows', (select coalesce(json_agg(t), '[]'::json) from (
      select * from searched
      order by
        (case when p_sort = 'asc' then created_at end) asc nulls last,
        (case when p_sort = 'asc' then null else created_at end) desc nulls last
      limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
    ) t)
  );
$_$;


--
-- Name: organization_quota_left(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.organization_quota_left(p_org uuid) RETURNS bigint
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
  select case
           when p_org is null then null
           when not public.is_org_member(p_org) then null
           when u.monthly_token_budget is null then null
           else greatest(u.monthly_token_budget - coalesce(u.tokens_used, 0), 0)
         end
    from public.organization_usage u
   where u.organization_id = p_org;
$$;


--
-- Name: FUNCTION organization_quota_left(p_org uuid); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.organization_quota_left(p_org uuid) IS 'الفاضل من حصة الشهر بس — مش الميزانية ولا المصروف. null = مفيش سقف أو المستخدم مش عضو.';


--
-- Name: phone_key(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.phone_key(raw text) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$
  select right(regexp_replace(coalesce(raw, ''), '[^0-9]', '', 'g'), 10);
$$;


--
-- Name: plugins_seed_builtin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.plugins_seed_builtin() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  target uuid;
begin
  select w.id into target
  from workspaces w
  join org_members m on m.organization_id = w.organization_id
  where m.user_id = auth.uid()
  order by w.created_at
  limit 1;
  if target is null then
    return 0;
  end if;
  return plugins_seed_builtin(target);
end;
$$;


--
-- Name: plugins_seed_builtin(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.plugins_seed_builtin(target_workspace uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  inserted integer := 0;
  org uuid;
begin
  -- 0217: مفيش استثناء. أي مساحة تتزرع، اللي بيطلبها لازم يكون محرر فيها.
  if not public.is_workspace_editor(target_workspace) then
    raise exception 'plugins_seed_forbidden' using errcode = '42501',
      hint = 'زرع البلاجنز للمساحة اللي انت عضو فيها بصلاحية كتابة.';
  end if;
  select organization_id into org from workspaces where id = target_workspace;
  if org is null then
    return 0;
  end if;

  insert into plugins (workspace_id, organization_id, key, name, kind, description, enabled, is_builtin)
  select target_workspace, org, seed.key, seed.name, seed.kind, seed.description, false, true
  from (values
    ('meta',       'ميتا (فيسبوك وإنستجرام)', 'channel',  'حملات وصفحات ميتا: قراءة الإنفاق والنتائج ونشر المحتوى.'),
    ('google_ads', 'جوجل إعلانات',            'channel',  'حملات جوجل: الكلمات والإنفاق والتحويلات.'),
    ('tiktok',     'تيك توك',                 'channel',  'حملات تيك توك ومحتوى الفيديو.'),
    ('ga4',        'جوجل أناليتكس 4',         'source',   'زيارات المتجر ومصادرها وسلوك الزائر.'),
    ('shopify',    'شوبيفاي',                 'source',   'منتجات وأوردرات متجر شوبيفاي.'),
    ('woo',        'ووكومرس',                 'source',   'منتجات وأوردرات متجر ووكومرس.'),
    ('salla',      'سلة',                     'source',   'منتجات وأوردرات متجر سلة.'),
    ('zid',        'زد',                      'source',   'منتجات وأوردرات متجر زد.'),
    ('hubspot',    'هب سبوت',                 'tool',     'جهات الاتصال والصفقات في هب سبوت.'),
    ('salesforce', 'سيلز فورس',               'tool',     'العملاء والفرص في سيلز فورس.'),
    ('zapier',     'زابير',                   'tool',     'ربط الشغل بأي خدمة تانية من غير كود.'),
    ('n8n',        'n8n',                     'tool',     'أتمتة داخلية على سيرفرك انت.'),
    ('csv_export', 'تصدير CSV',               'exporter', 'تصدير الأوردرات والمخرجات كملف CSV.'),
    ('sheet_export','تصدير شيت',              'exporter', 'تصدير الأرقام لشيت جوجل.')
  ) as seed(key, name, kind, description)
  where not exists (
    select 1 from plugins p where p.workspace_id = target_workspace and p.key = seed.key
  );
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;


--
-- Name: product_belongs(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.product_belongs(p_product uuid, p_ws uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.store_products p
     where p.id = p_product
       and p.workspace_id = p_ws
       and p.deleted_at is null
  );
$$;


--
-- Name: purchase_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchase_orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    supplier text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    expected_at date,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    received_at timestamp with time zone,
    CONSTRAINT purchase_orders_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'ordered'::text, 'received'::text, 'cancelled'::text])))
);


--
-- Name: purchase_order_receive(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.purchase_order_receive(p_po uuid) RETURNS public.purchase_orders
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  po purchase_orders;
  line record;
begin
  perform set_config('app.stock_ledger', 'on', true);
  select * into po from purchase_orders where id = p_po for update;
  if not found then raise exception 'purchase_order_not_found'; end if;
  if not is_workspace_editor(po.workspace_id) then raise exception 'not_allowed'; end if;
  if po.status = 'received' then raise exception 'already_received'; end if;
  if po.status = 'cancelled' then raise exception 'cancelled'; end if;

  -- ترتيب ثابت للأقفال: نفس ترتيب أي نداء تاني على نفس المنتجات
  for line in
    select * from purchase_order_items where purchase_order_id = p_po
     order by coalesce(variant_id, product_id)
  loop
    if line.variant_id is not null then
      update store_variants set stock = coalesce(stock, 0) + line.quantity
       where id = line.variant_id;

      insert into product_costs(workspace_id, variant_id, cost, updated_at)
      values (po.workspace_id, line.variant_id, line.unit_cost, now())
      on conflict (variant_id) where variant_id is not null
      do update set cost = excluded.cost, updated_at = now();

      insert into stock_movements(workspace_id, variant_id, product_id, delta, reason)
      values (po.workspace_id, line.variant_id, line.product_id, line.quantity, 'restock');
    else
      if line.product_id is null then
        raise exception 'purchase_line_has_no_product';
      end if;

      update store_products set stock = coalesce(stock, 0) + line.quantity
       where id = line.product_id;

      insert into product_costs(workspace_id, product_id, cost, updated_at)
      values (po.workspace_id, line.product_id, line.unit_cost, now())
      on conflict (product_id) where product_id is not null
      do update set cost = excluded.cost, updated_at = now();

      insert into stock_movements(workspace_id, product_id, delta, reason)
      values (po.workspace_id, line.product_id, line.quantity, 'restock');
    end if;
  end loop;

  update purchase_orders set status = 'received', received_at = now() where id = p_po
  returning * into po;
  return po;
end;
$$;


--
-- Name: FUNCTION purchase_order_receive(p_po uuid); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.purchase_order_receive(p_po uuid) IS 'استلام أمر شراء: بيزوّد ستوك المنتج/الفارينت ويكتب حركة restock مربوطة بالمنتج والفارينت. بيقفل صف الأمر (for update) وبيلف على السطور بترتيب ثابت، وبيفتح app.stock_ledger قبل أي تحديث ستوك. 0163: product_id بقى بيتكتب في فرع الفارينت كمان.';


--
-- Name: record_landing_page_version(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_landing_page_version() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if tg_op = 'INSERT' then
    insert into landing_page_versions (page_id, workspace_id, body, headline, written_by, source)
    values (new.id, new.workspace_id, coalesce(new.body, '{}'::jsonb), new.headline, auth.uid(), 'insert');
    return new;
  end if;

  -- 0248: مفيش تغيير في المحتوى → مفيش نسخة
  if new.body is not distinct from old.body and new.headline is not distinct from old.headline then
    return new;
  end if;

  insert into landing_page_versions (page_id, workspace_id, body, headline, written_by, source)
  values (old.id, old.workspace_id, coalesce(old.body, '{}'::jsonb), old.headline, auth.uid(), 'update');
  return new;
end
$$;


--
-- Name: record_model_usage(uuid, uuid, uuid, text, integer, integer, numeric); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_model_usage(p_organization_id uuid, p_workspace_id uuid, p_run_id uuid, p_model text, p_tokens_in integer, p_tokens_out integer, p_cost_usd numeric) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  spent bigint;
  caller text;
begin
  caller := coalesce(nullif(current_setting('role', true), ''), current_user::text);

  -- 1) anonymous callers have no business here at all
  if caller = 'anon' then
    raise exception 'record_model_usage: anonymous callers are not allowed' using errcode = '42501';
  end if;

  if p_organization_id is null then
    raise exception 'record_model_usage: organization is required' using errcode = '22023';
  end if;

  -- 2) a user call must belong to the organization; a trusted server call need not prove it
  if auth.uid() is not null and not public.is_org_member(p_organization_id) then
    raise exception 'record_model_usage: not a member of this organization' using errcode = '42501';
  end if;

  -- 3) the workspace must live inside that organization — for every caller, server included
  if p_workspace_id is not null and not exists (
    select 1 from public.workspaces w
     where w.id = p_workspace_id
       and w.organization_id = p_organization_id
  ) then
    raise exception 'record_model_usage: workspace does not belong to this organization' using errcode = '42501';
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


--
-- Name: reject_brand_brain_proposal(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reject_brand_brain_proposal(p_proposal uuid, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare p brand_brain_proposals;
begin
  select * into p from brand_brain_proposals where id = p_proposal for update;
  if not found then raise exception 'proposal_not_found'; end if;
  if not is_workspace_owner(p.workspace_id) then raise exception 'not_workspace_owner'; end if;
  if p.status <> 'pending' then raise exception 'proposal_already_decided:%', p.status; end if;

  update brand_brain_proposals
     set status = 'rejected',
         decided_by = auth.uid(),
         decided_at = now(),
         decision_note = p_note
   where id = p_proposal;
end $$;


--
-- Name: restore_landing_page(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.restore_landing_page(p_page uuid, p_version uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare
  v_page landing_pages;
  v_ver landing_page_versions;
  v_body jsonb;
  v_final jsonb;
  v_slug text;
  v_taken boolean := false;
  v_slug_freed boolean := false;
  v_options_kept boolean := false;
  v_changed boolean := false;
  v_is_owner boolean;
begin
  select * into v_page from public.landing_pages where id = p_page;
  if not found then
    raise exception 'page_not_found' using errcode = 'P0002';
  end if;

  if not public.is_workspace_editor(v_page.workspace_id) then
    raise exception 'not_allowed' using errcode = '42501',
      hint = 'الرجوع لنسخة قديمة للمحرر وأعلى — الviewer بيقرا بس.';
  end if;

  select * into v_ver
    from public.landing_page_versions
   where id = p_version and page_id = p_page;
  if not found then
    raise exception 'version_not_found' using errcode = 'P0002';
  end if;

  v_body := coalesce(v_ver.body, '{}'::jsonb);
  v_is_owner := public.is_workspace_owner(v_page.workspace_id);

  -- المحرر (مش المالك) ممنوع يغيّر عملة المتجر أو البيكسل: بنسيبهم زي ما هما على الصفحة.
  -- أي إعداد تاني (theme وغيره) بيترجّع عادي.
  if not v_is_owner then
    if (v_body -> 'options' -> 'currency') is distinct from (v_page.body -> 'options' -> 'currency') then
      if (v_page.body -> 'options') ? 'currency' then
        v_body := jsonb_set(v_body, '{options,currency}', v_page.body -> 'options' -> 'currency', true);
      else
        v_body := v_body #- '{options,currency}';
      end if;
      v_options_kept := true;
    end if;

    if (v_body -> 'options' -> 'pixels') is distinct from (v_page.body -> 'options' -> 'pixels') then
      if (v_page.body -> 'options') ? 'pixels' then
        v_body := jsonb_set(v_body, '{options,pixels}', v_page.body -> 'options' -> 'pixels', true);
      else
        v_body := v_body #- '{options,pixels}';
      end if;
      v_options_kept := true;
    end if;
  end if;

  v_final := v_body;

  -- الـslug متاخد من صفحة حيّة تانية؟
  v_slug := nullif(btrim(coalesce(v_final ->> 'slug', '')), '');
  if v_slug is not null then
    select exists (
      select 1
        from public.landing_pages p
       where p.id <> p_page
         and p.archived_at is null
         and (
           lower(btrim(coalesce(p.body ->> 'slug', ''))) = lower(v_slug)
           or lower(coalesce(p.slug, '')) = lower(v_slug)
         )
    ) into v_taken;
  end if;

  if v_taken then
    v_final := v_final - 'slug';
    v_slug_freed := true;
  end if;

  v_changed := (v_final is distinct from v_page.body)
            or (v_ver.headline is distinct from v_page.headline)
            or (v_slug_freed and v_page.slug is not null);

  if v_changed then
    if v_slug_freed then
      update public.landing_pages
         set body = v_final,
             headline = v_ver.headline,
             slug = null
       where id = p_page;
    else
      update public.landing_pages
         set body = v_final,
             headline = v_ver.headline
       where id = p_page;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'changed', v_changed,
    'page_id', p_page,
    'version_id', p_version,
    'written_at', v_ver.written_at,
    'slug_freed', v_slug_freed,
    'options_kept', v_options_kept
  );
end
$$;


--
-- Name: sales_report(uuid, timestamp with time zone, timestamp with time zone); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  if p_from is null or p_to is null or p_from >= p_to then
    raise exception 'invalid_period';
  end if;
  return (
    with scoped as (
      select o.id, o.status, o.total, o.governorate, o.created_at
      from public.landing_orders o
      where o.workspace_id = p_workspace
        and o.created_at >= p_from
        and o.created_at < p_to
        and o.archived_at is null
    ),
    paid as (select * from scoped where status <> 'cancelled'),
    refunds as (
      select coalesce(sum(r.amount), 0) as amt
      from public.store_returns r
      join paid p on p.id = r.order_id
      where r.status = 'refunded'
    )
    select jsonb_build_object(
      'orders', (select count(*) from scoped),
      'cancelled', (select count(*) from scoped where status = 'cancelled'),
      'withTotal', (select count(*) from paid where total is not null),
      'revenue', (select coalesce(sum(total), 0) from paid where total is not null),
      'refunded', (select amt from refunds),
      'net', (select coalesce(sum(total), 0) from paid where total is not null) - (select amt from refunds),
      'average', (select case when count(*) = 0 then null else round(avg(total)) end from paid where total is not null),
      'byDay', coalesce((
        select jsonb_agg(jsonb_build_object('day', day, 'orders', orders, 'revenue', revenue) order by day)
        from (select (created_at at time zone 'Africa/Cairo')::date as day, count(*) as orders,
                     coalesce(sum(total), 0) as revenue
              from paid group by 1) d), '[]'::jsonb),
      'byGovernorate', coalesce((
        select jsonb_agg(jsonb_build_object('governorate', governorate, 'orders', orders, 'revenue', revenue)
                         order by revenue desc, governorate)
        from (select coalesce(nullif(trim(governorate), ''), 'مش مسجّل') as governorate,
                     count(*) as orders, coalesce(sum(total), 0) as revenue
              from paid group by 1) g), '[]'::jsonb),
      'byStatus', coalesce((
        select jsonb_agg(jsonb_build_object('status', status, 'orders', orders) order by orders desc)
        from (select status, count(*) as orders from scoped group by 1) s), '[]'::jsonb)
    )
  );
end;
$$;


--
-- Name: FUNCTION sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone) IS 'تقرير بيع لمتجر واحد في فترة: عدد الأوردرات، الملغي، الإيراد، المتوسط، ويوم بيوم (بتوقيت القاهرة) ومحافظة بمحافظة (كل المحافظات). الأرقام بتتحسب في القاعدة، والملغي مش داخل الإيراد.';


--
-- Name: save_store_options(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_store_options(p_page uuid, p_options jsonb) RETURNS jsonb
    LANGUAGE sql
    SET search_path TO 'public'
    AS $$
  update public.landing_pages
     set body = jsonb_set(
                  coalesce(body, '{}'::jsonb),
                  '{options}',
                  coalesce(body -> 'options', '{}'::jsonb) || coalesce(p_options, '{}'::jsonb),
                  true
                )
   where id = p_page
     and public.is_workspace_owner(workspace_id)
  returning body -> 'options';
$$;


--
-- Name: FUNCTION save_store_options(p_page uuid, p_options jsonb); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.save_store_options(p_page uuid, p_options jsonb) IS 'بتدمج إعدادات المتجر (pixels/currency) على الصف الحالي في جملة واحدة — بدل قراءة في المتصفح وكتابة للجسم كله. بترجع الـoptions بعد الدمج، أو مفيش صف لو الصلاحية منعت أو الصفحة مش موجودة.';


--
-- Name: seed_agents_on_workspace(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.seed_agents_on_workspace() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  begin
    perform public.seed_builtin_agents(new.id);
  exception when others then
    insert into public.agent_seed_failures (workspace_id, err) values (new.id, sqlerrm);
  end;
  return new;
end
$$;


--
-- Name: seed_builtin_agents(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.seed_builtin_agents(p_workspace uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_org   uuid;
  c       record;
  v_def   uuid;
  v_next  integer;
  n_defs  integer := 0;
  n_vers  integer := 0;
begin
  select organization_id into v_org from public.workspaces where id = p_workspace;
  if v_org is null then
    return jsonb_build_object('ok', false, 'code', 'workspace_not_found');
  end if;

  select coalesce(max(order_no), 0) into v_next
    from public.agent_definitions
   where workspace_id = p_workspace and deleted_at is null;

  for c in select * from public.agent_catalog order by rank loop
    v_def := null;

    insert into public.agent_definitions
      (workspace_id, organization_id, key, name, order_no, is_builtin, category, shared)
    select p_workspace,
           v_org,
           c.key,
           c.def ->> 'name',
           v_next + 1,
           true,
           c.def ->> 'category',
           coalesce((c.def ->> 'shared')::boolean, false)
    where not exists (
      select 1 from public.agent_definitions d
       where d.workspace_id = p_workspace
         and d.key = c.key
         and d.deleted_at is null
    )
    on conflict (workspace_id, key) where deleted_at is null do nothing
    returning id into v_def;

    if v_def is null then
      continue;
    end if;

    v_next := v_next + 1;

    insert into public.agent_versions
    select (jsonb_populate_record(null::public.agent_versions,
             c.ver || jsonb_build_object(
               'id',                  gen_random_uuid(),
               'workspace_id',        p_workspace,
               'organization_id',     v_org,
               'agent_definition_id', v_def,
               'version',             1,
               'is_active',           true,
               'created_by',          null,
               'created_at',          now()
             ))).*;

    n_defs := n_defs + 1;
    n_vers := n_vers + 1;
  end loop;

  return jsonb_build_object('ok', true, 'definitions', n_defs, 'versions', n_vers);
end
$$;


--
-- Name: seed_shipping_rates(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.seed_shipping_rates() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  insert into shipping_rates (workspace_id, governorate, price)
  select new.id, g.name, null::numeric
  from (values ('القاهرة'), ('الجيزة'), ('القليوبية'), ('الإسكندرية'), ('الدقهلية'), ('الشرقية'),
  ('الغربية'), ('المنوفية'), ('كفر الشيخ'), ('البحيرة'), ('دمياط'), ('بورسعيد'),
  ('الإسماعيلية'), ('السويس'), ('بني سويف'), ('الفيوم'), ('المنيا'), ('أسيوط'),
  ('سوهاج'), ('قنا'), ('الأقصر'), ('أسوان'), ('البحر الأحمر'), ('مطروح'),
  ('شمال سيناء'), ('جنوب سيناء'), ('الوادي الجديد')) as g(name)
  on conflict (workspace_id, governorate) do nothing;
  return new;
end $$;


--
-- Name: set_tenant_columns(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_tenant_columns() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare m record; v_count int;
begin
  if new.workspace_id is null then
    select count(*) into v_count
    from memberships m2
    where m2.user_id = auth.uid() and m2.deleted_at is null;

    if v_count = 0 then
      raise exception 'no_workspace_for_user';
    end if;

    if v_count > 1 then
      raise exception 'ambiguous_workspace: member of % workspaces — workspace_id must be sent explicitly', v_count;
    end if;

    select m2.workspace_id, m2.organization_id into m
    from memberships m2
    where m2.user_id = auth.uid() and m2.deleted_at is null;

    new.workspace_id := m.workspace_id;
    new.organization_id := m.organization_id;

  elsif new.organization_id is null then
    select w.organization_id into new.organization_id from workspaces w where w.id = new.workspace_id;
  end if;

  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end
$$;


--
-- Name: stale_later_stages(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.stale_later_stages() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  -- second guard against recursion, independent of the trigger WHEN clause
  if pg_trigger_depth() > 1 then return new; end if;
  if new.status = 'done' and old.status is distinct from 'done' then
    update run_stages
       set status = 'stale', updated_at = now()
     where run_id = new.run_id and stage_no > new.stage_no and status = 'done';
  end if;
  return new;
end $$;


--
-- Name: stall_stale_runs(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.stall_stale_runs(p_minutes integer DEFAULT 30) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_n integer;
begin
  with stale as (
    select r.id
      from public.runs r
     where r.status = 'running'
       and r.deleted_at is null
       and greatest(
             r.updated_at,
             coalesce((select max(rs.updated_at) from public.run_stages rs where rs.run_id = r.id), r.updated_at),
             coalesce((select max(sc.created_at) from public.stage_calls sc where sc.run_id = r.id), r.updated_at)
           ) < now() - make_interval(mins => p_minutes)
  )
  update public.runs r
     set status = 'stalled'
    from stale s
   where r.id = s.id;

  get diagnostics v_n = row_count;
  return v_n;
end $$;


--
-- Name: stamp_created_by(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.stamp_created_by() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;


--
-- Name: stock_adjust(uuid, uuid, uuid, integer, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.stock_adjust(p_workspace uuid, p_product uuid, p_variant uuid, p_delta integer, p_reason text DEFAULT 'adjustment'::text, p_note text DEFAULT NULL::text) RETURNS TABLE(old_stock integer, new_stock integer)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_old integer;
  v_new integer;
  v_ws  uuid;
  v_reason text := coalesce(nullif(btrim(p_reason), ''), 'adjustment');
begin
  if p_delta is null or p_delta = 0 then
    raise exception 'delta_required';
  end if;

  if p_workspace is null or not public.is_workspace_editor(p_workspace) then
    raise exception 'not_allowed';
  end if;

  if v_reason not in ('sale','oversold','return','restock','cancelled','returned','adjustment','correction') then
    raise exception 'reason_not_allowed: % (allowed: sale, oversold, return, restock, cancelled, returned, adjustment, correction)', v_reason;
  end if;

  -- من هنا التريجر مايكتبش حركة تانية.
  perform set_config('app.stock_ledger', 'on', true);

  if p_variant is not null then
    select v.stock, v.workspace_id into v_old, v_ws
      from public.store_variants v
     where v.id = p_variant and v.product_id = p_product
     for update;
    if not found then raise exception 'variant_not_found'; end if;
    if v_ws <> p_workspace then raise exception 'workspace_mismatch'; end if;

    v_new := coalesce(v_old, 0) + p_delta;
    if v_new < 0 then
      raise exception 'stock_below_zero: % -> %', coalesce(v_old, 0), v_new;
    end if;

    update public.store_variants set stock = v_new where id = p_variant;
    insert into public.stock_movements (workspace_id, product_id, variant_id, delta, reason, note)
    values (p_workspace, p_product, p_variant, p_delta, v_reason, p_note);
  else
    select p.stock into v_old
      from public.store_products p
     where p.id = p_product and p.workspace_id = p_workspace
     for update;
    if not found then raise exception 'product_not_found'; end if;

    v_new := coalesce(v_old, 0) + p_delta;
    if v_new < 0 then
      raise exception 'stock_below_zero: % -> %', coalesce(v_old, 0), v_new;
    end if;

    update public.store_products set stock = v_new where id = p_product;
    insert into public.stock_movements (workspace_id, product_id, variant_id, delta, reason, note)
    values (p_workspace, p_product, null, p_delta, v_reason, p_note);
  end if;

  return query select coalesce(v_old, 0), v_new;
end $$;


--
-- Name: stock_adjustment_ledger(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.stock_adjustment_ledger() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if coalesce(current_setting('app.stock_ledger', true), 'off') = 'on' then
    return new;
  end if;
  if new.stock is not distinct from old.stock then
    return new;
  end if;

  insert into public.stock_movements (workspace_id, product_id, variant_id, delta, reason)
  values (
    new.workspace_id,
    case when tg_table_name = 'store_products' then new.id end,
    case when tg_table_name = 'store_variants' then new.id end,
    coalesce(new.stock, 0) - coalesce(old.stock, 0),
    'adjustment'
  );
  return new;
end;
$$;


--
-- Name: stock_opening_ledger(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.stock_opening_ledger() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if coalesce(current_setting('app.stock_ledger', true), 'off') = 'on' then
    return new;
  end if;

  if coalesce(new.stock, 0) > 0 then
    insert into public.stock_movements (workspace_id, product_id, variant_id, delta, reason)
    values (
      new.workspace_id,
      case when tg_table_name = 'store_products' then new.id end,
      case when tg_table_name = 'store_variants' then new.id end,
      new.stock,
      'opening'
    );
  end if;

  return new;
end
$$;


--
-- Name: stock_take(uuid, uuid, uuid, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.stock_take(p_workspace uuid, p_product uuid, p_variant uuid, p_qty integer, p_ref uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare v_old integer; v_want integer; v_applied integer;
begin
  -- The stock ledger's own trigger records an `adjustment` for every write it sees. The two functions
  -- that already move stock raise this flag before touching a count, so a sale is one movement and
  -- not two. Without this line the same sale is written twice: `sale -1` and `adjustment -1`.
  perform set_config('app.stock_ledger', 'on', true);

  v_want := -coalesce(p_qty, 1);

  if p_variant is not null then
    select stock into v_old from public.store_variants
     where id = p_variant and workspace_id = p_workspace for update;
    if not found or v_old is null then return 0; end if;

    if v_old + v_want < 0 then
      v_applied := -v_old;
      update public.store_variants set stock = 0 where id = p_variant;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (p_workspace, p_variant, v_applied, 'oversold', p_ref);
    else
      v_applied := v_want;
      update public.store_variants set stock = v_old + v_want where id = p_variant;
      insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
      values (p_workspace, p_variant, v_applied, 'sale', p_ref);
    end if;
    return v_applied;
  end if;

  if p_product is not null then
    select stock into v_old from public.store_products
     where id = p_product and workspace_id = p_workspace for update;
    if not found or v_old is null then return 0; end if;

    if v_old + v_want < 0 then
      v_applied := -v_old;
      update public.store_products set stock = 0 where id = p_product;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (p_workspace, p_product, v_applied, 'oversold', p_ref);
    else
      v_applied := v_want;
      update public.store_products set stock = v_old + v_want where id = p_product;
      insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
      values (p_workspace, p_product, v_applied, 'sale', p_ref);
    end if;
    return v_applied;
  end if;

  return 0;
end;
$$;


--
-- Name: store_carts_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.store_carts_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'cart_workspace_immutable';
  end if;
  if new.store_id is distinct from old.store_id then
    raise exception 'cart_store_immutable';
  end if;
  if new.recovered_order_id is distinct from old.recovered_order_id and new.recovered_order_id is not null then
    raise exception 'cart_recovery_not_allowed';
  end if;
  return new;
end $$;


--
-- Name: store_posts_for_slug(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.store_posts_for_slug(p_slug text) RETURNS TABLE(id uuid, title text, slug text, excerpt text, body text, cover_url text, published_at timestamp with time zone, updated_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select p.id, p.title, p.slug, p.excerpt, p.body, p.cover_url, p.published_at, p.updated_at
    from public.store_posts p
   where p.status = 'published'
     and p.workspace_id = (
       select lp.workspace_id from public.landing_pages lp
        where lower(btrim(lp.body->>'slug')) = lower(btrim(p_slug))
        limit 1
     )
$$;


--
-- Name: store_returns; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_returns (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    order_id uuid NOT NULL,
    status text DEFAULT 'requested'::text NOT NULL,
    reason text DEFAULT 'other'::text NOT NULL,
    note text,
    amount numeric(12,2),
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    approved_at timestamp with time zone,
    received_at timestamp with time zone,
    refunded_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_returns_amount_check CHECK (((amount IS NULL) OR (amount >= (0)::numeric))),
    CONSTRAINT store_returns_reason_check CHECK ((reason = ANY (ARRAY['defective'::text, 'damaged'::text, 'wrong_item'::text, 'not_as_described'::text, 'late'::text, 'changed_mind'::text, 'other'::text]))),
    CONSTRAINT store_returns_refunded_needs_amount CHECK (((status <> 'refunded'::text) OR ((amount IS NOT NULL) AND (amount > (0)::numeric)))),
    CONSTRAINT store_returns_status_check CHECK ((status = ANY (ARRAY['requested'::text, 'approved'::text, 'received'::text, 'refunded'::text])))
);


--
-- Name: store_return_set_status(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.store_return_set_status(p_return uuid, p_status text) RETURNS public.store_returns
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  r store_returns;
  step integer;
  target integer;
  line record;
begin
  perform set_config('app.stock_ledger', 'on', true);
  select * into r from store_returns where id = p_return for update;
  if not found then raise exception 'return_not_found'; end if;
  if not is_workspace_editor(r.workspace_id) then raise exception 'not_allowed'; end if;

  step := case r.status
    when 'requested' then 1 when 'approved' then 2 when 'received' then 3 when 'refunded' then 4 else 0 end;
  target := case p_status
    when 'requested' then 1 when 'approved' then 2 when 'received' then 3 when 'refunded' then 4 else 0 end;

  if target = 0 then raise exception 'unknown_status'; end if;
  if target < step then raise exception 'status_goes_forward_only'; end if;

  if target >= 3 and step < 3 then
    for line in
      select variant_id, quantity from store_return_items
       where return_id = p_return and restock and variant_id is not null
       order by variant_id
    loop
      update store_variants
         set stock = stock + line.quantity
       where id = line.variant_id and stock is not null;
      if found then
        insert into public.stock_movements(workspace_id, variant_id, delta, reason, ref_order_id)
        values (r.workspace_id, line.variant_id, line.quantity, 'return', r.order_id);
      end if;
    end loop;

    for line in
      select product_id, quantity from store_return_items
       where return_id = p_return and restock and variant_id is null and product_id is not null
       order by product_id
    loop
      update public.store_products
         set stock = stock + line.quantity
       where id = line.product_id and stock is not null;
      if found then
        insert into public.stock_movements(workspace_id, product_id, delta, reason, ref_order_id)
        values (r.workspace_id, line.product_id, line.quantity, 'return', r.order_id);
      end if;
    end loop;
  end if;

  update store_returns set
    status = p_status,
    approved_at = case when p_status = 'approved' and approved_at is null then now() else approved_at end,
    received_at = case when p_status = 'received' and received_at is null then now() else received_at end,
    refunded_at = case when p_status = 'refunded' and refunded_at is null then now() else refunded_at end
  where id = p_return
  returning * into r;

  return r;
end;
$$;


--
-- Name: store_reviews_for_slug(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.store_reviews_for_slug(p_slug text) RETURNS TABLE(id uuid, product_id uuid, customer_name text, rating integer, body text, created_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select r.id, r.product_id, r.customer_name, r.rating, r.body, r.created_at
    from public.store_reviews r
   where r.status = 'published'
     and r.workspace_id = (
       select lp.workspace_id from public.landing_pages lp
        where lower(btrim(lp.body->>'slug')) = lower(btrim(p_slug))
        limit 1
     )
$$;


--
-- Name: store_rules(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.store_rules(p_ws uuid) RETURNS TABLE(cod_fee numeric, free_over numeric)
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select r.cod_fee, r.free_over
    from public.store_rules r
   where r.workspace_id = p_ws
     and public.workspace_has_storefront(p_ws)
$$;


--
-- Name: FUNCTION store_rules(p_ws uuid); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.store_rules(p_ws uuid) IS 'قواعد المتجر اللي الزائر محتاجها: رسوم التحصيل وحد الشحن المجاني. security definer عشان الزائر ميلاقيش الجدول أصلاً.';


--
-- Name: store_shipping_rates(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.store_shipping_rates(p_ws uuid) RETURNS TABLE(governorate text, price numeric, is_free boolean)
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select r.governorate, r.price, r.is_free
    from public.shipping_rates r
   where r.workspace_id = p_ws
     and public.workspace_has_storefront(p_ws)
$$;


--
-- Name: store_shipping_rules(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.store_shipping_rules(p_ws uuid) RETURNS TABLE(free_over numeric, cod_fee numeric)
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select r.free_over, r.cod_fee
    from public.store_shipping_rules r
   where r.workspace_id = p_ws
     and public.workspace_has_storefront(p_ws)
$$;


--
-- Name: sync_order_refund_state(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sync_order_refund_state() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  v_cap numeric;
  v_refunded numeric;
  v_order landing_orders;
begin
  select * into v_order from public.landing_orders where id = new.order_id for update;
  if not found then return null; end if;

  v_cap := coalesce(v_order.cod_collected, case when v_order.status = 'delivered' then v_order.total else 0 end, 0);

  select coalesce(sum(amount), 0) into v_refunded
    from public.store_returns
   where order_id = new.order_id and status = 'refunded';

  -- بالظبط: كل اللي دخل رجع. جزئي بيفضل 'paid' والفرق بيتقال في صفحة الأوردر.
  if v_cap > 0 and v_refunded = v_cap and v_order.payment_status is distinct from 'refunded' then
    update public.landing_orders set payment_status = 'refunded' where id = new.order_id;
  -- وتصحيح المبلغ لتحت بيرجّع الحالة: الرد بقى جزئي، فالأوردر مش «مردود بالكامل» تاني.
  elsif v_cap > 0 and v_refunded < v_cap and v_order.payment_status = 'refunded' then
    update public.landing_orders set payment_status = 'paid' where id = new.order_id;
  end if;

  return null;
end
$$;


--
-- Name: sync_org_member(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sync_org_member() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
declare
  v_org uuid;
  v_role text := new.role;
begin
  select w.organization_id into v_org from public.workspaces w where w.id = new.workspace_id;
  if v_org is null then
    return new; -- a workspace with no organization has nothing to mirror into
  end if;
  if v_role is not null and not exists (select 1 from public.role_permissions rp where rp.role_key = v_role) then
    -- Unknown role: do not invent permissions for it, and leave a row that says so rather than one that lies.
    v_role := null;
  end if;

  insert into public.org_members (organization_id, user_id, role_key, created_by, updated_at)
  values (v_org, new.user_id, coalesce(v_role, 'viewer'), new.user_id, now())
  on conflict (organization_id, user_id) do update
     set role_key = coalesce(v_role, public.org_members.role_key),
         updated_at = now(),
         deleted_at = case when new.deleted_at is null then null else now() end
   where public.org_members.role_key is distinct from coalesce(v_role, public.org_members.role_key)
      or public.org_members.deleted_at is distinct from (case when new.deleted_at is null then null else now() end);

  return new;
end;
$$;


--
-- Name: FUNCTION sync_org_member(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.sync_org_member() IS 'بيزامن عضوية المساحة مع org_members: الدور زي ما هو لو role_permissions عارفاه، وغير كده صف بلا صلاحيات (viewer) بدل اختراع.';


--
-- Name: touch_membership_row(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.touch_membership_row() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  new.updated_at := now();
  new.version := coalesce(old.version, 1) + 1;
  return new;
end
$$;


--
-- Name: track_order(text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.track_order(p_slug text, p_number text, p_phone text) RETURNS TABLE(order_no bigint, status text, payment_status text, total numeric, created_at timestamp with time zone, bundle text, governorate text, refunded numeric)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $_$
declare
  v_slug text := nullif(trim(coalesce(p_slug, '')), '');
  v_digits text := regexp_replace(coalesce(p_number, ''), '\D', '', 'g');
  v_hex text := lower(regexp_replace(coalesce(p_number, ''), '[^0-9a-zA-Z]', '', 'g'));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if v_slug is null or (v_digits = '' and v_hex = '') then
    return;
  end if;
  -- 0250: شرط 0239 متساب زي ما هو — الموبايل الكامل المطبَّع، مش آخر ٩ أرقام.
  -- نسخة الباني كانت بترجّع لـ right(...,9)، وده اللي 0239 سدّته: عميلين بيتشاركوا آخر ٩ أرقام
  -- كان واحد فيهم يقدر يقرا أوردر التاني.
  if length(public.normalized_phone(p_phone)) < 10 then
    return;
  end if;

  return query
  select o.order_no,
         o.status,
         o.payment_status,
         o.total,
         o.created_at,
         o.bundle,
         o.governorate,
         coalesce((
           select sum(r.amount)
             from public.store_returns r
            where r.order_id = o.id
              and r.status = 'refunded'
         ), 0)::numeric as refunded
    from public.landing_orders o
    join public.landing_pages p on p.id = o.landing_id
   where p.body->>'slug' = v_slug
     and o.workspace_id = p.workspace_id
     and public.normalized_phone(o.phone) = public.normalized_phone(p_phone)
     and (
       (v_digits ~ '^[0-9]{1,9}$' and o.order_no = v_digits::bigint)
       or (length(v_hex) >= 8 and replace(o.id::text, '-', '') like v_hex || '%')
     )
   order by o.created_at desc
   limit 1;
end;
$_$;


--
-- Name: unarchive_landing_page(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.unarchive_landing_page(p_page uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare
  v_page public.landing_pages;
  v_body jsonb;
  v_slug text;
  v_taken boolean := false;
  v_slug_freed boolean := false;
begin
  select * into v_page from public.landing_pages where id = p_page;
  if not found then
    raise exception 'page_not_found' using errcode = 'P0002';
  end if;

  if not public.is_workspace_editor(v_page.workspace_id) then
    raise exception 'not_allowed' using errcode = '42501',
      hint = 'الرجوع من الأرشيف للمحرر وأعلى — الviewer بيقرا بس.';
  end if;

  -- صفحة حيّة أصلاً: مفيش حاجة تتعمل، والنجاح المتكرر أسهل للواجهة من خطأ
  if v_page.archived_at is null then
    return jsonb_build_object(
      'ok', true,
      'page_id', p_page,
      'slug_freed', false,
      'already_live', true
    );
  end if;

  v_body := coalesce(v_page.body, '{}'::jsonb);
  v_slug := nullif(btrim(coalesce(v_body ->> 'slug', '')), '');

  if v_slug is not null then
    select exists (
      select 1
        from public.landing_pages p
       where p.id <> p_page
         and p.archived_at is null
         and (
           lower(btrim(coalesce(p.body ->> 'slug', ''))) = lower(v_slug)
           or lower(coalesce(p.slug, '')) = lower(v_slug)
         )
    ) into v_taken;
  end if;

  if v_taken then
    v_body := v_body - 'slug';
    v_slug_freed := true;
    update public.landing_pages
       set archived_at = null,
           slug = null,
           body = v_body
     where id = p_page;
  else
    update public.landing_pages
       set archived_at = null
     where id = p_page;
  end if;

  return jsonb_build_object(
    'ok', true,
    'page_id', p_page,
    'slug_freed', v_slug_freed
  );
end
$$;


--
-- Name: workspace_has_published_store(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.workspace_has_published_store(p_ws uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1
      from public.landing_pages p
     where p.workspace_id = p_ws
       and p.archived_at is null
       and nullif(btrim(p.body ->> 'html'), '') is not null
  )
$$;


--
-- Name: workspace_has_store(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.workspace_has_store(p_ws uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1
      from public.landing_pages p
     where p.workspace_id = p_ws
       and p.archived_at is null
       and nullif(btrim(p.body ->> 'slug'), '') is not null
  )
$$;


--
-- Name: workspace_has_storefront(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.workspace_has_storefront(p_ws uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1
      from public.landing_pages p
     where p.workspace_id = p_ws
       and p.archived_at is null
       and p.slug is not null
       and coalesce(jsonb_typeof(p.body -> 'options'), 'missing') = 'object'
  )
$$;


--
-- Name: workspace_members(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.workspace_members(p_workspace uuid) RETURNS TABLE(user_id uuid, email text, role public.member_role, joined_at timestamp with time zone)
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select m.user_id, u.email::text, m.role, m.created_at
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


--
-- Name: account_closure; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.account_closure (
    user_id uuid NOT NULL,
    closed_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_catalog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_catalog (
    key text NOT NULL,
    rank integer NOT NULL,
    def jsonb NOT NULL,
    ver jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_definitions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_definitions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    key text NOT NULL,
    name text NOT NULL,
    order_no integer NOT NULL,
    is_builtin boolean DEFAULT false NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    category text,
    shared boolean DEFAULT false NOT NULL
);


--
-- Name: agent_seed_failures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_seed_failures (
    id bigint NOT NULL,
    workspace_id uuid NOT NULL,
    err text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: agent_seed_failures_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.agent_seed_failures_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: agent_seed_failures_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.agent_seed_failures_id_seq OWNED BY public.agent_seed_failures.id;


--
-- Name: agent_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    agent_definition_id uuid NOT NULL,
    version integer NOT NULL,
    mission text,
    business_goal text,
    role text,
    inputs jsonb DEFAULT '[]'::jsonb NOT NULL,
    reads_from_brand_brain jsonb DEFAULT '[]'::jsonb NOT NULL,
    writes_to_brand_brain jsonb DEFAULT '[]'::jsonb NOT NULL,
    frameworks_used jsonb DEFAULT '[]'::jsonb NOT NULL,
    thinking_process jsonb DEFAULT '[]'::jsonb NOT NULL,
    validation jsonb DEFAULT '[]'::jsonb NOT NULL,
    retry_rules jsonb DEFAULT '[]'::jsonb NOT NULL,
    approval_rules jsonb DEFAULT '[]'::jsonb NOT NULL,
    output_schema jsonb DEFAULT '[]'::jsonb NOT NULL,
    confidence_rules jsonb DEFAULT '[]'::jsonb NOT NULL,
    escalation_rules jsonb DEFAULT '[]'::jsonb NOT NULL,
    success_criteria jsonb DEFAULT '[]'::jsonb NOT NULL,
    failure_criteria jsonb DEFAULT '[]'::jsonb NOT NULL,
    dependencies jsonb DEFAULT '[]'::jsonb NOT NULL,
    logging jsonb DEFAULT '[]'::jsonb NOT NULL,
    owner text,
    source_text text,
    system_prompt text,
    is_active boolean DEFAULT false NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    memory jsonb,
    tests jsonb,
    retry jsonb,
    approval jsonb,
    escalation jsonb
);


--
-- Name: COLUMN agent_versions.validation; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.agent_versions.validation IS 'What makes an answer from this agent acceptable. Array of strings, null when not stated.';


--
-- Name: COLUMN agent_versions.memory; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.agent_versions.memory IS 'What this agent is expected to remember between stages. Array of strings, null when not stated.';


--
-- Name: COLUMN agent_versions.tests; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.agent_versions.tests IS 'How to check this agent still works. Array of strings, null when not stated.';


--
-- Name: COLUMN agent_versions.retry; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.agent_versions.retry IS 'What this agent does when its answer is rejected. Array of strings, null when not stated.';


--
-- Name: COLUMN agent_versions.approval; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.agent_versions.approval IS 'What this agent may not do without a human. Array of strings, null when not stated.';


--
-- Name: COLUMN agent_versions.escalation; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.agent_versions.escalation IS 'When this agent stops and asks instead of guessing. Array of strings, null when not stated.';


--
-- Name: approvals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.approvals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    type public.approval_type NOT NULL,
    status public.approval_status DEFAULT 'pending'::public.approval_status NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    note text,
    decided_by uuid,
    decided_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone,
    organization_id uuid NOT NULL
);


--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    workspace_id uuid,
    actor_id uuid DEFAULT auth.uid(),
    action text NOT NULL,
    entity text NOT NULL,
    entity_id text,
    before jsonb,
    after jsonb,
    at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid
);


--
-- Name: COLUMN audit_log.actor_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audit_log.actor_id IS 'مين عمل الحدث. افتراضيًا auth.uid().';


--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.audit_log_id_seq OWNED BY public.audit_log.id;


--
-- Name: benchmark_cases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.benchmark_cases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid,
    kind text NOT NULL,
    name text NOT NULL,
    input text NOT NULL,
    expectations jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT benchmark_cases_kind_check CHECK ((kind = ANY (ARRAY['research'::text, 'copywriting'::text, 'media_buying'::text, 'brand'::text, 'positioning'::text, 'messaging'::text, 'offers'::text, 'analytics'::text])))
);


--
-- Name: benchmark_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.benchmark_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    case_id uuid NOT NULL,
    agent_key text,
    version integer,
    score numeric,
    passed boolean,
    output_text text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT benchmark_runs_score_check CHECK (((score IS NULL) OR (score >= (0)::numeric)))
);


--
-- Name: blocked_phones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blocked_phones (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    phone text NOT NULL,
    reason text,
    source_order_id uuid,
    blocked_by uuid,
    blocked_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: brain_suggestions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.brain_suggestions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid NOT NULL,
    run_id uuid,
    run_stage_id uuid,
    agent_key text,
    field_key text NOT NULL,
    field_label_ar text,
    current_value text,
    suggested_value text NOT NULL,
    tag text NOT NULL,
    confidence numeric(5,2),
    source_note text,
    status text DEFAULT 'pending'::text NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT brain_suggestions_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'rejected'::text]))),
    CONSTRAINT brain_suggestions_tag_check CHECK ((tag = ANY (ARRAY['fact'::text, 'inference'::text, 'assumption'::text, 'missing'::text])))
);


--
-- Name: brand_brain_conflicts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.brand_brain_conflicts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    field_a text NOT NULL,
    field_b text NOT NULL,
    description text NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone,
    organization_id uuid NOT NULL
);


--
-- Name: brand_brain_field_defs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.brand_brain_field_defs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    section_key text NOT NULL,
    field_key text NOT NULL,
    label text NOT NULL,
    field_type text DEFAULT 'text'::text NOT NULL,
    missing_question text NOT NULL,
    columns jsonb,
    order_no integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: brand_brain_proposals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.brand_brain_proposals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid NOT NULL,
    run_id uuid,
    run_stage_id uuid,
    field text NOT NULL,
    value jsonb NOT NULL,
    tag public.claim_tag NOT NULL,
    source text,
    rationale text,
    status public.approval_status DEFAULT 'pending'::public.approval_status NOT NULL,
    proposed_by text NOT NULL,
    proposed_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_by uuid,
    decided_at timestamp with time zone,
    decision_note text,
    created_by uuid,
    CONSTRAINT brand_brain_proposals_tag_check CHECK ((tag = ANY (ARRAY['FACT'::public.claim_tag, 'INFERENCE'::public.claim_tag, 'ASSUMPTION'::public.claim_tag]))),
    CONSTRAINT proposal_decision_is_complete CHECK ((((status = 'pending'::public.approval_status) AND (decided_by IS NULL) AND (decided_at IS NULL)) OR ((status <> 'pending'::public.approval_status) AND (decided_by IS NOT NULL) AND (decided_at IS NOT NULL)))),
    CONSTRAINT proposal_fact_needs_source CHECK (((tag <> 'FACT'::public.claim_tag) OR ((source IS NOT NULL) AND (btrim(source) <> ''::text)))),
    CONSTRAINT proposal_inference_needs_basis CHECK (((tag <> 'INFERENCE'::public.claim_tag) OR ((rationale IS NOT NULL) AND (btrim(rationale) <> ''::text))))
);


--
-- Name: brand_brain_sections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.brand_brain_sections (
    key text NOT NULL,
    label text NOT NULL,
    order_no integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: brand_brain_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.brand_brain_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    version integer NOT NULL,
    section_key text NOT NULL,
    field_key text NOT NULL,
    item_key text DEFAULT 'default'::text NOT NULL,
    value jsonb,
    tag public.claim_tag NOT NULL,
    source text,
    confidence public.confidence_level,
    diff jsonb NOT NULL,
    reason text,
    author text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid NOT NULL
);


--
-- Name: ceo_memory; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ceo_memory (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid,
    kind text NOT NULL,
    statement text NOT NULL,
    metric text,
    target numeric,
    due_on date,
    status text DEFAULT 'active'::text NOT NULL,
    source text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ceo_memory_kind_check CHECK ((kind = ANY (ARRAY['vision'::text, 'long_term_strategy'::text, 'annual_goal'::text, 'quarterly_goal'::text, 'risk'::text, 'priority'::text, 'company_goal'::text]))),
    CONSTRAINT ceo_memory_status_check CHECK ((status = ANY (ARRAY['active'::text, 'met'::text, 'missed'::text, 'dropped'::text])))
);


--
-- Name: chain_runs_archive; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chain_runs_archive (
    archived_at timestamp with time zone DEFAULT now() NOT NULL,
    row_data jsonb NOT NULL
);


--
-- Name: TABLE chain_runs_archive; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.chain_runs_archive IS 'داخلي. أرشيف صفوف chain_runs قبل إسقاط الجدول (0130_drop_chain). الكتابة من ميجريشنات القاعدة بس. RLS مفعّل وصفر سياسات بالقصد.';


--
-- Name: clients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.clients (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    name text NOT NULL,
    country text,
    currency text,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone,
    organization_id uuid NOT NULL,
    CONSTRAINT clients_country_check CHECK (((country IS NULL) OR (country ~ '^[A-Z]{2}$'::text)))
);


--
-- Name: copy_drafts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.copy_drafts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid NOT NULL,
    batch integer DEFAULT 1 NOT NULL,
    channel text DEFAULT 'generic'::text NOT NULL,
    hook text NOT NULL,
    body text NOT NULL,
    cta text NOT NULL,
    core_promise text,
    violations text[] DEFAULT '{}'::text[] NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    framework text,
    angle text,
    hook_type text,
    segment text,
    awareness text,
    objection text,
    platform text,
    combination text
);


--
-- Name: coupon_redemptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.coupon_redemptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    coupon_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    order_id uuid,
    phone text,
    amount numeric(12,2) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT coupon_redemptions_amount_check CHECK ((amount >= (0)::numeric))
);


--
-- Name: coupons; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.coupons (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    code text NOT NULL,
    kind text DEFAULT 'percent'::text NOT NULL,
    value numeric(12,2) DEFAULT 0 NOT NULL,
    min_total numeric(12,2) DEFAULT 0 NOT NULL,
    max_uses integer,
    uses_count integer DEFAULT 0 NOT NULL,
    per_customer integer,
    starts_at timestamp with time zone,
    ends_at timestamp with time zone,
    active boolean DEFAULT true NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by uuid,
    CONSTRAINT coupons_kind_check CHECK ((kind = ANY (ARRAY['percent'::text, 'fixed'::text, 'free_shipping'::text]))),
    CONSTRAINT coupons_max_uses_check CHECK (((max_uses IS NULL) OR (max_uses > 0))),
    CONSTRAINT coupons_min_total_check CHECK ((min_total >= (0)::numeric)),
    CONSTRAINT coupons_per_customer_check CHECK (((per_customer IS NULL) OR (per_customer > 0))),
    CONSTRAINT coupons_uses_count_check CHECK ((uses_count >= 0)),
    CONSTRAINT coupons_value_check CHECK ((value >= (0)::numeric))
);


--
-- Name: customer_segments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_segments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    name text NOT NULL,
    min_orders integer,
    min_spend numeric(12,2),
    governorate text,
    last_order_days integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_segments_last_order_days_check CHECK (((last_order_days IS NULL) OR (last_order_days >= 1))),
    CONSTRAINT customer_segments_min_orders_check CHECK (((min_orders IS NULL) OR (min_orders >= 1))),
    CONSTRAINT customer_segments_min_spend_check CHECK (((min_spend IS NULL) OR (min_spend >= (0)::numeric)))
);


--
-- Name: experiment_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.experiment_variants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    experiment_id uuid NOT NULL,
    label text NOT NULL,
    content text NOT NULL,
    impressions integer DEFAULT 0 NOT NULL,
    conversions integer DEFAULT 0 NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT experiment_variants_conversions_check CHECK ((conversions >= 0)),
    CONSTRAINT experiment_variants_impressions_check CHECK ((impressions >= 0)),
    CONSTRAINT variant_conversions_within_impressions CHECK ((conversions <= impressions))
);


--
-- Name: experiments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.experiments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid NOT NULL,
    name text NOT NULL,
    hypothesis text,
    metric text DEFAULT 'conversion_rate'::text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    winner_label text,
    decided_at timestamp with time zone,
    decision_note text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT experiments_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'running'::text, 'decided'::text, 'abandoned'::text])))
);


--
-- Name: feature_flags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.feature_flags (
    key text NOT NULL,
    default_enabled boolean DEFAULT false NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: frameworks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.frameworks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid,
    organization_id uuid,
    name text NOT NULL,
    category text,
    purpose text,
    use_cases jsonb,
    when_not_to_use jsonb,
    required_inputs jsonb,
    process jsonb,
    expected_outputs jsonb,
    validation_rules jsonb,
    quality_checklist jsonb,
    confidence_rules jsonb,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone
);


--
-- Name: hook_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hook_templates (
    id text NOT NULL,
    template text NOT NULL,
    slots integer DEFAULT 0 NOT NULL,
    slot_ratio numeric,
    words integer,
    shape text,
    sections text[] DEFAULT '{}'::text[] NOT NULL,
    groups text[] DEFAULT '{}'::text[] NOT NULL,
    codes text[] DEFAULT '{}'::text[] NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    purpose text[] DEFAULT '{}'::text[] NOT NULL,
    n_hooks integer,
    example text,
    top_fillers jsonb,
    source text DEFAULT 'library'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid,
    run_id uuid,
    kind text NOT NULL,
    status text DEFAULT 'queued'::text NOT NULL,
    priority integer DEFAULT 100 NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    max_attempts integer DEFAULT 3 NOT NULL,
    run_after timestamp with time zone DEFAULT now() NOT NULL,
    started_at timestamp with time zone,
    finished_at timestamp with time zone,
    last_error text,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    canceled_at timestamp with time zone,
    canceled_by uuid,
    CONSTRAINT jobs_kind_check CHECK ((kind = ANY (ARRAY['research'::text, 'strategy'::text, 'assets'::text, 'optimization'::text, 'report'::text, 'export'::text, 'autofill'::text]))),
    CONSTRAINT jobs_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'running'::text, 'done'::text, 'failed'::text, 'canceled'::text])))
);


--
-- Name: landing_brief_generations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.landing_brief_generations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    cache_key text NOT NULL,
    options jsonb NOT NULL,
    placeholders jsonb DEFAULT '[]'::jsonb NOT NULL,
    sources jsonb DEFAULT '[]'::jsonb NOT NULL,
    notes jsonb DEFAULT '[]'::jsonb NOT NULL,
    model text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT lbg_model_check CHECK (((model IS NULL) OR (model = ANY (ARRAY['openai_compatible'::text, 'cloudflare_ai'::text]))))
);


--
-- Name: landing_order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.landing_order_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    product_id uuid,
    variant_id uuid,
    name text,
    qty integer NOT NULL,
    unit_price numeric(12,2),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT landing_order_items_qty_check CHECK ((qty > 0)),
    CONSTRAINT landing_order_items_unit_price_nonneg CHECK ((unit_price >= (0)::numeric))
);


--
-- Name: landing_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.landing_orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    landing_id uuid,
    name text NOT NULL,
    phone text NOT NULL,
    governorate text NOT NULL,
    address text NOT NULL,
    bundle text,
    status text DEFAULT 'new'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    total numeric(12,2),
    confirmed_at timestamp with time zone,
    shipped_at timestamp with time zone,
    delivered_at timestamp with time zone,
    returned_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    ship_attempts integer DEFAULT 0 NOT NULL,
    courier text,
    cod_collected numeric(12,2),
    workspace_id uuid,
    notes text,
    shipping numeric(12,2),
    waybill_no text,
    waybill_at timestamp with time zone,
    payment_status text DEFAULT 'unpaid'::text NOT NULL,
    viewed_at timestamp with time zone,
    notes_shared boolean DEFAULT false NOT NULL,
    campaign_source text,
    campaign_name text,
    session_source text,
    session_seconds integer,
    sessions integer,
    first_seen_at timestamp with time zone,
    order_no bigint,
    spam_at timestamp with time zone,
    spam_by uuid,
    quantity integer,
    unit_price numeric(12,2),
    source text,
    variant_id uuid,
    archived_at timestamp with time zone,
    payment_method text,
    product_id uuid,
    discount numeric(12,2) DEFAULT 0 NOT NULL,
    coupon_code text,
    fee numeric(12,2),
    channel text,
    CONSTRAINT landing_orders_channel_check CHECK (((channel IS NULL) OR (channel = ANY (ARRAY['store'::text, 'landing'::text, 'manual'::text])))),
    CONSTRAINT landing_orders_cod_collected_check CHECK (((cod_collected IS NULL) OR (cod_collected >= (0)::numeric))),
    CONSTRAINT landing_orders_discount_le_total CHECK ((discount <= (total)::numeric)),
    CONSTRAINT landing_orders_discount_nonneg CHECK ((discount >= (0)::numeric)),
    CONSTRAINT landing_orders_fee_nonneg CHECK (((fee IS NULL) OR (fee >= (0)::numeric))),
    CONSTRAINT landing_orders_payment_status_check CHECK ((payment_status = ANY (ARRAY['unpaid'::text, 'paid'::text, 'payment_failed'::text, 'refund_pending'::text, 'refunded'::text]))),
    CONSTRAINT landing_orders_quantity_check CHECK (((quantity IS NULL) OR (quantity > 0))),
    CONSTRAINT landing_orders_session_seconds_check CHECK ((COALESCE(session_seconds, 0) >= 0)),
    CONSTRAINT landing_orders_sessions_check CHECK ((COALESCE(sessions, 0) >= 0)),
    CONSTRAINT landing_orders_ship_attempts_check CHECK ((COALESCE(ship_attempts, 0) >= 0)),
    CONSTRAINT landing_orders_shipping_check CHECK (((shipping IS NULL) OR (shipping >= (0)::numeric))),
    CONSTRAINT landing_orders_status_check CHECK ((status = ANY (ARRAY['new'::text, 'confirmed'::text, 'preparing'::text, 'awaiting_shipment'::text, 'shipped'::text, 'delivered'::text, 'cancelled'::text, 'shipment_returned'::text, 'return_requested'::text, 'returning'::text, 'returned'::text]))),
    CONSTRAINT landing_orders_total_check CHECK (((total IS NULL) OR (total >= (0)::numeric))),
    CONSTRAINT landing_orders_unit_price_check CHECK (((unit_price IS NULL) OR (unit_price >= (0)::numeric)))
);


--
-- Name: COLUMN landing_orders.cod_collected; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.landing_orders.cod_collected IS 'المبلغ اللي الكوري حصّله فعلًا — numeric(12,2) زي باقي الفلوس، بياخد قروش.';


--
-- Name: COLUMN landing_orders.quantity; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.landing_orders.quantity IS 'عدد الوحدات في الأوردر. null = مش مسجّل، مش صفر.';


--
-- Name: COLUMN landing_orders.unit_price; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.landing_orders.unit_price IS 'سعر الوحدة وقت الأوردر. null = مش مسجّل، مش مجاني.';


--
-- Name: COLUMN landing_orders.fee; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.landing_orders.fee IS 'رسوم التحصيل. بتتكتب من الاستخراج وقت 0183، وNULL معناها إن الاستخراج مش متسق (unit_price فاضي أو الناتج سالب/≥ الإجمالي) — مش صفر.';


--
-- Name: COLUMN landing_orders.channel; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.landing_orders.channel IS 'Which door the order came through: store (the storefront), landing (a landing page), manual (typed by a person). Null on orders placed before 0186 that cannot be sorted.';


--
-- Name: landing_orders_scope_audit; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.landing_orders_scope_audit (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ran_at timestamp with time zone DEFAULT now() NOT NULL,
    total bigint NOT NULL,
    from_page bigint NOT NULL,
    unscoped bigint NOT NULL
);


--
-- Name: TABLE landing_orders_scope_audit; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.landing_orders_scope_audit IS 'داخلي. تدقيق نطاق أوردرات اللاندنج. الكتابة من دالة داخلية. RLS مفعّل وصفر سياسات بالقصد.';


--
-- Name: landing_page_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.landing_page_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    page_id uuid NOT NULL,
    workspace_id uuid,
    body jsonb NOT NULL,
    headline text,
    written_by uuid,
    written_at timestamp with time zone DEFAULT now() NOT NULL,
    source text DEFAULT 'update'::text NOT NULL,
    CONSTRAINT landing_page_versions_source_check CHECK ((source = ANY (ARRAY['insert'::text, 'update'::text])))
);


--
-- Name: landing_pages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.landing_pages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid NOT NULL,
    campaign_promise text NOT NULL,
    headline text NOT NULL,
    subheadline text,
    body jsonb DEFAULT '{}'::jsonb NOT NULL,
    promise_match boolean DEFAULT false NOT NULL,
    violations jsonb DEFAULT '[]'::jsonb NOT NULL,
    conflicts jsonb DEFAULT '[]'::jsonb NOT NULL,
    model text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    slug text,
    archived_at timestamp with time zone,
    CONSTRAINT landing_pages_body_object CHECK ((jsonb_typeof(body) = 'object'::text)),
    CONSTRAINT landing_pages_conflicts_array CHECK ((jsonb_typeof(conflicts) = 'array'::text)),
    CONSTRAINT landing_pages_slug_not_blank CHECK ((((body ->> 'slug'::text) IS NULL) OR (btrim((body ->> 'slug'::text)) <> ''::text))),
    CONSTRAINT landing_pages_violations_array CHECK ((jsonb_typeof(violations) = 'array'::text))
);


--
-- Name: landing_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.landing_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid,
    project_id uuid,
    name text NOT NULL,
    activity text,
    options jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: layer_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.layer_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid NOT NULL,
    layer text NOT NULL,
    body text NOT NULL,
    read_layers integer DEFAULT 0 NOT NULL,
    evidence_count integer DEFAULT 0 NOT NULL,
    model text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT layer_runs_layer_check CHECK ((layer = ANY (ARRAY['market_research'::text, 'brand_strategy'::text, 'positioning_messaging'::text, 'communication_strategy'::text, 'content_strategy'::text, 'creative_strategy'::text]))),
    CONSTRAINT layer_runs_model_check CHECK (((model IS NULL) OR (model = ANY (ARRAY['openai_compatible'::text, 'cloudflare_ai'::text]))))
);


--
-- Name: memberships; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.memberships (
    workspace_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role public.member_role DEFAULT 'viewer'::public.member_role NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone,
    organization_id uuid NOT NULL
);


--
-- Name: notification_reads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notification_reads (
    notification_id uuid NOT NULL,
    user_id uuid NOT NULL,
    read_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid,
    user_id uuid,
    channel text DEFAULT 'in_app'::text NOT NULL,
    event text NOT NULL,
    title text NOT NULL,
    body text,
    status text DEFAULT 'pending'::text NOT NULL,
    sent_at timestamp with time zone,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT notifications_body_len CHECK ((char_length(body) <= 500)),
    CONSTRAINT notifications_channel_check CHECK ((channel = ANY (ARRAY['in_app'::text, 'email'::text, 'whatsapp'::text, 'slack'::text, 'web_push'::text, 'telegram'::text]))),
    CONSTRAINT notifications_event_check CHECK ((event = ANY (ARRAY['research_complete'::text, 'qa_failed'::text, 'approval_needed'::text, 'budget_warning'::text, 'performance_drop'::text, 'optimization_ready'::text, 'run_finished'::text, 'run_failed'::text, 'new_order'::text]))),
    CONSTRAINT notifications_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text, 'read'::text]))),
    CONSTRAINT notifications_title_len CHECK ((char_length(title) <= 200))
);


--
-- Name: order_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_contacts (
    order_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    email text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: order_counters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_counters (
    workspace_id uuid NOT NULL,
    next_no bigint DEFAULT 1 NOT NULL
);


--
-- Name: TABLE order_counters; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.order_counters IS 'داخلي. عدّاد أرقام الأوردرات لكل مساحة، بيتقرا ويتكتب من next_order_no() (security definer). RLS مفعّل وصفر سياسات بالقصد.';


--
-- Name: order_emails; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_emails (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    order_id uuid NOT NULL,
    to_email text NOT NULL,
    subject text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    provider text DEFAULT 'brevo'::text NOT NULL,
    provider_id text,
    error text,
    created_by uuid,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT order_emails_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text])))
);


--
-- Name: order_ips; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_ips (
    order_id uuid NOT NULL,
    workspace_id uuid NOT NULL,
    ip text,
    ip_country text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: order_limit_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_limit_events (
    id bigint NOT NULL,
    workspace_id uuid NOT NULL,
    scope text NOT NULL,
    hit_count integer,
    ip text,
    phone_key text,
    at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: order_limit_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.order_limit_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: order_limit_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.order_limit_events_id_seq OWNED BY public.order_limit_events.id;


--
-- Name: order_phone_history; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.order_phone_history WITH (security_invoker='true') AS
 SELECT workspace_id,
    phone,
    count(*) FILTER (WHERE (status = 'delivered'::text)) AS delivered,
    count(*) FILTER (WHERE (status = ANY (ARRAY['returned'::text, 'shipment_returned'::text]))) AS returned,
    count(*) AS total
   FROM public.landing_orders
  WHERE (workspace_id IS NOT NULL)
  GROUP BY workspace_id, phone;


--
-- Name: order_tracking_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_tracking_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    order_id uuid NOT NULL,
    status text,
    note text,
    happened_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT order_tracking_events_status_check CHECK ((status = ANY (ARRAY['preparing'::text, 'confirmed'::text, 'shipped'::text, 'delivered'::text, 'cancelled'::text, 'returned'::text])))
);


--
-- Name: org_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.org_members (
    organization_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role_key text DEFAULT 'viewer'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone
);


--
-- Name: organization_api_keys; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_api_keys (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    label text NOT NULL,
    prefix text NOT NULL,
    hash text NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    revoked_at timestamp with time zone
);


--
-- Name: organization_flags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_flags (
    organization_id uuid NOT NULL,
    flag_key text NOT NULL,
    enabled boolean NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_settings (
    organization_id uuid NOT NULL,
    ai_model_deep text,
    ai_model_cheap text,
    templates jsonb DEFAULT '[]'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    active_project_id uuid
);


--
-- Name: COLUMN organization_settings.active_project_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.organization_settings.active_project_id IS 'آخر مشروع اختاره المستخدم — الشاشات بتقراه من الكوكي، والـcron بيقراه من هنا.';


--
-- Name: organization_usage; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_usage (
    organization_id uuid NOT NULL,
    monthly_token_budget bigint,
    tokens_used bigint DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organizations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    owner_id uuid NOT NULL,
    plan text DEFAULT 'free'::text NOT NULL,
    spend_cap_usd numeric(10,2) DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone
);


--
-- Name: peer_reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.peer_reviews (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid,
    run_id uuid,
    reviewer_agent text NOT NULL,
    reviewed_agent text NOT NULL,
    kind text NOT NULL,
    reviewer_score numeric,
    writer_score numeric,
    detail text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT peer_reviews_kind_check CHECK ((kind = ANY (ARRAY['score'::text, 'conflict'::text]))),
    CONSTRAINT peer_reviews_scores_check CHECK (((COALESCE(reviewer_score, (0)::numeric) >= (0)::numeric) AND (COALESCE(writer_score, (0)::numeric) >= (0)::numeric)))
);


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.permissions (
    key text NOT NULL,
    label text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: playbooks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.playbooks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid,
    kind text NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    source text,
    evidence text,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    stage_keys text[] DEFAULT '{}'::text[] NOT NULL,
    CONSTRAINT playbooks_kind_check CHECK ((kind = ANY (ARRAY['sop'::text, 'framework'::text, 'decision_rule'::text, 'best_practice'::text, 'campaign_template'::text, 'sales_playbook'::text, 'creative_playbook'::text, 'media_buying_playbook'::text]))),
    CONSTRAINT playbooks_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'retired'::text])))
);


--
-- Name: COLUMN playbooks.stage_keys; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.playbooks.stage_keys IS 'The agent keys this playbook applies to. Empty means every stage. Read only when PLAYBOOK_SCOPING=on.';


--
-- Name: plugin_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plugin_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    plugin_id uuid NOT NULL,
    run_id uuid,
    ok boolean NOT NULL,
    duration_ms integer,
    input jsonb,
    output jsonb,
    error_text text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT plugin_runs_duration_ms_check CHECK (((duration_ms IS NULL) OR (duration_ms >= 0)))
);


--
-- Name: plugins; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.plugins (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    key text NOT NULL,
    name text NOT NULL,
    kind text NOT NULL,
    description text,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    is_builtin boolean DEFAULT false NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT plugins_kind_check CHECK ((kind = ANY (ARRAY['source'::text, 'channel'::text, 'tool'::text, 'exporter'::text])))
);


--
-- Name: product_costs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_costs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    product_id uuid,
    variant_id uuid,
    cost numeric(12,2),
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT product_costs_cost_nonneg CHECK (((cost IS NULL) OR (cost >= (0)::numeric))),
    CONSTRAINT product_costs_one_target CHECK ((num_nonnulls(product_id, variant_id) = 1))
);


--
-- Name: project_assets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_assets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid,
    project_id uuid,
    kind text DEFAULT 'other'::text NOT NULL,
    name text NOT NULL,
    url text NOT NULL,
    mime text,
    byte_size bigint,
    version integer DEFAULT 1 NOT NULL,
    parent_asset_id uuid,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT project_assets_kind_check CHECK ((kind = ANY (ARRAY['image'::text, 'document'::text, 'video'::text, 'other'::text]))),
    CONSTRAINT project_assets_version_check CHECK ((version >= 1))
);


--
-- Name: project_files; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    project_id uuid NOT NULL,
    filename text NOT NULL,
    mime_type text,
    byte_size bigint,
    storage_path text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone,
    organization_id uuid NOT NULL
);


--
-- Name: project_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid,
    project_id uuid NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    goal jsonb DEFAULT '{}'::jsonb NOT NULL,
    plan jsonb DEFAULT '{}'::jsonb NOT NULL,
    missing_goal_fields text[] DEFAULT '{}'::text[] NOT NULL,
    missing_knowledge text[] DEFAULT '{}'::text[] NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    approved_at timestamp with time zone,
    approved_by uuid,
    CONSTRAINT project_plans_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'approved'::text])))
);


--
-- Name: projects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.projects (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    client_id uuid NOT NULL,
    product_name text NOT NULL,
    country text NOT NULL,
    category text,
    website text,
    status public.project_status DEFAULT 'draft'::public.project_status NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone,
    organization_id uuid NOT NULL,
    CONSTRAINT projects_country_check CHECK (((country IS NULL) OR (country ~ '^[A-Z]{2}$'::text)))
);


--
-- Name: prompt_registry; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prompt_registry (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid,
    organization_id uuid,
    kind text NOT NULL,
    number integer NOT NULL,
    title text NOT NULL,
    source_text text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    owner_agent text,
    inputs jsonb,
    outputs jsonb,
    depends_on jsonb,
    test_cases jsonb,
    rollback_version integer,
    approval_state text DEFAULT 'pending'::text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT prompt_registry_approval_state_check CHECK ((approval_state = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text]))),
    CONSTRAINT prompt_registry_kind_check CHECK ((kind = ANY (ARRAY['master'::text, 'vision'::text, 'contract'::text, 'agent'::text, 'framework'::text, 'engine'::text])))
);


--
-- Name: prompt_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prompt_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid,
    agent_key text,
    prompt_text text NOT NULL,
    model text NOT NULL,
    output_text text,
    tokens_in integer,
    tokens_out integer,
    duration_ms integer,
    rating integer,
    note text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT prompt_runs_rating_check CHECK (((rating >= 1) AND (rating <= 5))),
    CONSTRAINT prompt_runs_tokens_in_check CHECK ((COALESCE(tokens_in, 0) >= 0)),
    CONSTRAINT prompt_runs_tokens_out_check CHECK ((COALESCE(tokens_out, 0) >= 0))
);


--
-- Name: purchase_order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchase_order_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    purchase_order_id uuid NOT NULL,
    product_id uuid NOT NULL,
    variant_id uuid,
    quantity integer NOT NULL,
    unit_cost numeric(12,2) NOT NULL,
    CONSTRAINT purchase_order_items_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT purchase_order_items_unit_cost_check CHECK ((unit_cost >= (0)::numeric))
);


--
-- Name: push_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    user_id uuid NOT NULL,
    endpoint text NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.role_permissions (
    role_key text NOT NULL,
    permission_key text NOT NULL
);


--
-- Name: roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.roles (
    key text NOT NULL,
    label text NOT NULL,
    is_system boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: run_stages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.run_stages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    run_id uuid NOT NULL,
    stage_no integer NOT NULL,
    agent_key text NOT NULL,
    status public.run_stage_status DEFAULT 'pending'::public.run_stage_status NOT NULL,
    score numeric(3,1),
    rounds integer DEFAULT 0 NOT NULL,
    started_at timestamp with time zone,
    finished_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    last_error text,
    tokens_in integer,
    tokens_out integer,
    judge jsonb,
    CONSTRAINT run_stages_rounds_check CHECK (((rounds >= 0) AND (rounds <= 2))),
    CONSTRAINT run_stages_score_check CHECK (((score IS NULL) OR ((score >= (0)::numeric) AND (score <= (10)::numeric)))),
    CONSTRAINT run_stages_stage_no_check CHECK ((stage_no >= 1)),
    CONSTRAINT run_stages_tokens_in_check CHECK ((COALESCE(tokens_in, 0) >= 0)),
    CONSTRAINT run_stages_tokens_out_check CHECK ((COALESCE(tokens_out, 0) >= 0))
);


--
-- Name: runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid NOT NULL,
    mode public.run_mode DEFAULT 'full'::public.run_mode NOT NULL,
    status public.run_status DEFAULT 'queued'::public.run_status NOT NULL,
    started_at timestamp with time zone,
    finished_at timestamp with time zone,
    cost_usd numeric(10,4) DEFAULT 0 NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    call_count integer,
    prompt_tokens bigint,
    completion_tokens bigint,
    last_error text,
    CONSTRAINT runs_completion_tokens_check CHECK ((COALESCE(completion_tokens, (0)::bigint) >= 0)),
    CONSTRAINT runs_cost_usd_check CHECK ((cost_usd >= (0)::numeric)),
    CONSTRAINT runs_prompt_tokens_check CHECK ((COALESCE(prompt_tokens, (0)::bigint) >= 0))
);


--
-- Name: run_totals; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.run_totals WITH (security_invoker='true') AS
 SELECT r.id AS run_id,
    r.workspace_id,
    r.organization_id,
    r.status,
    r.started_at,
    r.finished_at,
    count(s.id) AS stages_total,
    count(*) FILTER (WHERE (s.status = 'done'::public.run_stage_status)) AS stages_done,
    count(*) FILTER (WHERE (s.status = 'flagged'::public.run_stage_status)) AS stages_flagged,
    count(*) FILTER (WHERE (s.status = 'needs_user'::public.run_stage_status)) AS stages_needs_user,
    count(*) FILTER (WHERE (s.status = 'rejected'::public.run_stage_status)) AS stages_rejected,
    count(*) FILTER (WHERE (s.status = 'pending'::public.run_stage_status)) AS stages_pending,
    COALESCE(sum(s.tokens_in), (0)::bigint) AS tokens_in,
    COALESCE(sum(s.tokens_out), (0)::bigint) AS tokens_out
   FROM (public.runs r
     LEFT JOIN public.run_stages s ON ((s.run_id = r.id)))
  GROUP BY r.id, r.workspace_id, r.organization_id, r.status, r.started_at, r.finished_at;


--
-- Name: schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schedules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid,
    kind text NOT NULL,
    cadence text NOT NULL,
    timezone text DEFAULT 'Africa/Cairo'::text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    next_run_at timestamp with time zone DEFAULT now() NOT NULL,
    last_run_at timestamp with time zone,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT schedules_cadence_check CHECK ((cadence = ANY (ARRAY['hourly'::text, 'daily'::text, 'weekly'::text, 'monthly'::text]))),
    CONSTRAINT schedules_kind_check CHECK ((kind = ANY (ARRAY['weekly_optimization'::text, 'competitor_scan'::text, 'trend_scan'::text, 'brand_health'::text, 'campaign_audit'::text, 'analytics_refresh'::text, 'report_generation'::text, 'knowledge_sync'::text])))
);


--
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    key text NOT NULL,
    value jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone,
    organization_id uuid NOT NULL,
    CONSTRAINT settings_value_object CHECK ((jsonb_typeof(value) = 'object'::text))
);


--
-- Name: shipping_rates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipping_rates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    governorate text NOT NULL,
    price numeric(10,2),
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    is_free boolean DEFAULT false NOT NULL,
    CONSTRAINT shipping_rates_price_check CHECK ((is_free OR (price IS NULL) OR (price > (0)::numeric)))
);


--
-- Name: stage_calls; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stage_calls (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    run_id uuid NOT NULL,
    run_stage_id uuid NOT NULL,
    kind text NOT NULL,
    round integer DEFAULT 1 NOT NULL,
    model text,
    prompt_tokens integer,
    completion_tokens integer,
    duration_ms integer,
    outcome text NOT NULL,
    error_text text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    agent_version_id uuid,
    CONSTRAINT stage_calls_completion_tokens_check CHECK (((completion_tokens IS NULL) OR (completion_tokens >= 0))),
    CONSTRAINT stage_calls_duration_ms_check CHECK (((duration_ms IS NULL) OR (duration_ms >= 0))),
    CONSTRAINT stage_calls_kind_check CHECK ((kind = ANY (ARRAY['writer'::text, 'judge'::text, 'repair'::text]))),
    CONSTRAINT stage_calls_model_check CHECK (((model IS NULL) OR (model = ANY (ARRAY['openai_compatible'::text, 'cloudflare_ai'::text])))),
    CONSTRAINT stage_calls_outcome_check CHECK ((outcome = ANY (ARRAY['ok'::text, 'parse_error'::text, 'http_error'::text, 'rejected'::text]))),
    CONSTRAINT stage_calls_prompt_tokens_check CHECK (((prompt_tokens IS NULL) OR (prompt_tokens >= 0))),
    CONSTRAINT stage_calls_round_check CHECK ((round >= 1))
);


--
-- Name: COLUMN stage_calls.agent_version_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stage_calls.agent_version_id IS 'The agent_versions row whose prompt produced this call. NULL on calls recorded before 0055.';


--
-- Name: stage_output_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stage_output_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    project_id uuid NOT NULL,
    run_id uuid,
    run_stage_id uuid,
    stage_no integer NOT NULL,
    kind text DEFAULT 'output'::text NOT NULL,
    version_no integer NOT NULL,
    body text NOT NULL,
    source_version_id uuid,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT stage_output_versions_kind_check CHECK ((kind = ANY (ARRAY['output'::text, 'hook'::text, 'script'::text, 'copy'::text]))),
    CONSTRAINT stage_output_versions_stage_no_check CHECK (((stage_no >= 1) AND (stage_no <= 30))),
    CONSTRAINT stage_output_versions_version_no_check CHECK ((version_no >= 1))
);


--
-- Name: stage_outputs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stage_outputs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid NOT NULL,
    run_stage_id uuid NOT NULL,
    claims jsonb DEFAULT '[]'::jsonb NOT NULL,
    missing jsonb DEFAULT '[]'::jsonb NOT NULL,
    assumptions jsonb DEFAULT '[]'::jsonb NOT NULL,
    body text,
    self_score jsonb,
    next_action text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reasoning text,
    recommendations jsonb,
    project_id uuid NOT NULL,
    tool_decisions jsonb DEFAULT '[]'::jsonb NOT NULL
);


--
-- Name: COLUMN stage_outputs.reasoning; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stage_outputs.reasoning IS 'The stage''s own analysis, verbatim. NULL on rows written before 0028.';


--
-- Name: COLUMN stage_outputs.recommendations; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stage_outputs.recommendations IS 'The stage''s recommendations as a JSON array of strings; distribution lines carry [قناة: …] and [رحلة: …]. NULL on rows written before 0028.';


--
-- Name: COLUMN stage_outputs.tool_decisions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.stage_outputs.tool_decisions IS 'Tool calls the stage asked for: tool, effect, accepted, reason, grantFrom. Empty when the tool layer is off or nothing was asked for.';


--
-- Name: stock_movements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.stock_movements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    variant_id uuid,
    delta integer NOT NULL,
    reason text NOT NULL,
    ref_order_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    product_id uuid,
    note text,
    CONSTRAINT stock_movements_reason_check CHECK ((reason = ANY (ARRAY['sale'::text, 'oversold'::text, 'return'::text, 'restock'::text, 'cancelled'::text, 'returned'::text, 'shipment_returned'::text, 'adjustment'::text, 'correction'::text, 'opening'::text])))
);


--
-- Name: store_carts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_carts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    store_id uuid,
    token text NOT NULL,
    phone text,
    lines jsonb DEFAULT '[]'::jsonb NOT NULL,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    recovered_order_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_carts_lines_array CHECK ((jsonb_typeof(lines) = 'array'::text))
);


--
-- Name: store_domains; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_domains (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    store_id uuid NOT NULL,
    domain text NOT NULL,
    target text NOT NULL,
    verify_token text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    last_checked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_domains_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'verified'::text, 'failed'::text])))
);


--
-- Name: store_posts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_posts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    title text NOT NULL,
    slug text NOT NULL,
    excerpt text,
    body text DEFAULT ''::text NOT NULL,
    cover_url text,
    status text DEFAULT 'draft'::text NOT NULL,
    published_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_posts_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text])))
);


--
-- Name: store_posts_public; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.store_posts_public WITH (security_invoker='true') AS
 SELECT id,
    title,
    slug,
    excerpt,
    body,
    cover_url,
    published_at,
    updated_at
   FROM public.store_posts
  WHERE (status = 'published'::text);


--
-- Name: store_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    external_id text,
    name text NOT NULL,
    price numeric(12,2),
    currency text DEFAULT 'EGP'::text,
    image_url text,
    product_url text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    read_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    sale_price numeric(12,2),
    displayed_price numeric(12,2),
    collection text,
    description text,
    images jsonb DEFAULT '[]'::jsonb NOT NULL,
    stock integer,
    low_stock_at integer,
    deleted_at timestamp with time zone,
    CONSTRAINT store_products_currency_check CHECK (((currency IS NOT NULL) AND (currency = ANY (ARRAY['EGP'::text, 'SAR'::text, 'AED'::text, 'USD'::text, 'KWD'::text, 'QAR'::text, 'BHD'::text, 'OMR'::text, 'JOD'::text])))),
    CONSTRAINT store_products_displayed_price_check CHECK (((displayed_price IS NULL) OR (displayed_price >= (0)::numeric))),
    CONSTRAINT store_products_images_array CHECK ((jsonb_typeof(images) = 'array'::text)),
    CONSTRAINT store_products_low_stock_at_check CHECK (((low_stock_at IS NULL) OR (low_stock_at >= 0))),
    CONSTRAINT store_products_price_check CHECK (((price IS NULL) OR (price >= (0)::numeric))),
    CONSTRAINT store_products_sale_not_above_price CHECK (((sale_price IS NULL) OR (price IS NULL) OR (sale_price <= price))),
    CONSTRAINT store_products_sale_price_check CHECK (((sale_price IS NULL) OR (sale_price >= (0)::numeric))),
    CONSTRAINT store_products_stock_check CHECK (((stock IS NULL) OR (stock >= 0)))
);


--
-- Name: COLUMN store_products.price; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.store_products.price IS 'سعر المنتج كما تقوله اللوحة — لا يُحسب ولا يُرتّب.';


--
-- Name: COLUMN store_products.sale_price; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.store_products.sale_price IS 'سعر التخفيض كما تقوله اللوحة، حتى لو طلع أعلى من سعر المنتج.';


--
-- Name: COLUMN store_products.displayed_price; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.store_products.displayed_price IS 'الرقم اللي صفحة المتجر بتعرضه — الشاشة تطبع ده.';


--
-- Name: COLUMN store_products.collection; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.store_products.collection IS 'اسم المجموعة اللي المنتج بيظهر فيها على المتجر. null = مش في مجموعة.';


--
-- Name: store_return_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_return_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    return_id uuid NOT NULL,
    product_id uuid,
    variant_id uuid,
    title text NOT NULL,
    quantity integer NOT NULL,
    restock boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_return_items_quantity_check CHECK ((quantity > 0))
);


--
-- Name: store_reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_reviews (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    product_id uuid NOT NULL,
    order_id uuid NOT NULL,
    customer_name text NOT NULL,
    rating integer NOT NULL,
    body text,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_reviews_rating_check CHECK (((rating >= 1) AND (rating <= 5))),
    CONSTRAINT store_reviews_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'published'::text, 'hidden'::text])))
);


--
-- Name: store_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_rules (
    workspace_id uuid NOT NULL,
    cod_fee numeric(12,2) DEFAULT 0 NOT NULL,
    free_over numeric(12,2),
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    CONSTRAINT store_rules_cod_fee_check CHECK ((cod_fee >= (0)::numeric)),
    CONSTRAINT store_rules_free_over_check CHECK (((free_over IS NULL) OR (free_over >= (0)::numeric)))
);


--
-- Name: store_shipping_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_shipping_rules (
    workspace_id uuid NOT NULL,
    free_over numeric(12,2),
    cod_fee numeric(12,2),
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_shipping_rules_cod_fee_check CHECK (((cod_fee IS NULL) OR (cod_fee >= (0)::numeric))),
    CONSTRAINT store_shipping_rules_free_over_check CHECK (((free_over IS NULL) OR (free_over >= (0)::numeric)))
);


--
-- Name: store_upsells; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_upsells (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    product_id uuid NOT NULL,
    upsell_id uuid NOT NULL,
    place text DEFAULT 'product'::text NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_upsells_check CHECK ((product_id <> upsell_id)),
    CONSTRAINT store_upsells_place_check CHECK ((place = ANY (ARRAY['product'::text, 'cart'::text])))
);


--
-- Name: store_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_variants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    product_id uuid NOT NULL,
    label text NOT NULL,
    price numeric(12,2),
    stock integer,
    "position" integer DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    image_url text,
    sku text,
    barcode text,
    weight_g integer,
    CONSTRAINT store_variants_price_check CHECK (((price IS NULL) OR (price >= (0)::numeric))),
    CONSTRAINT store_variants_stock_check CHECK (((stock IS NULL) OR (stock >= 0))),
    CONSTRAINT store_variants_weight_g_check CHECK (((weight_g IS NULL) OR (weight_g >= 0)))
);


--
-- Name: telegram_bindings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.telegram_bindings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    chat_id text,
    bot_token text,
    enabled boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: vocab_values; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vocab_values (
    id bigint NOT NULL,
    box text NOT NULL,
    value text NOT NULL,
    hits integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: vocab_values_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vocab_values_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vocab_values_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vocab_values_id_seq OWNED BY public.vocab_values.id;


--
-- Name: workflows; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workflows (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    organization_id uuid,
    project_id uuid,
    name text DEFAULT 'سير العمل'::text NOT NULL,
    definition jsonb DEFAULT '{"edges": [], "nodes": []}'::jsonb NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT workflows_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'archived'::text])))
);


--
-- Name: workspace_invites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspace_invites (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workspace_id uuid NOT NULL,
    email text NOT NULL,
    role public.member_role DEFAULT 'viewer'::public.member_role NOT NULL,
    token uuid DEFAULT gen_random_uuid() NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    invited_by uuid,
    accepted_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    accepted_at timestamp with time zone,
    expires_at timestamp with time zone DEFAULT (now() + '7 days'::interval) NOT NULL,
    CONSTRAINT workspace_invites_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'revoked'::text])))
);


--
-- Name: workspaces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workspaces (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    owner_id uuid NOT NULL,
    plan text DEFAULT 'free'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by uuid,
    deleted_at timestamp with time zone,
    organization_id uuid NOT NULL
);


--
-- Name: agent_seed_failures id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_seed_failures ALTER COLUMN id SET DEFAULT nextval('public.agent_seed_failures_id_seq'::regclass);


--
-- Name: audit_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log ALTER COLUMN id SET DEFAULT nextval('public.audit_log_id_seq'::regclass);


--
-- Name: order_limit_events id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_limit_events ALTER COLUMN id SET DEFAULT nextval('public.order_limit_events_id_seq'::regclass);


--
-- Name: vocab_values id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vocab_values ALTER COLUMN id SET DEFAULT nextval('public.vocab_values_id_seq'::regclass);


--
-- Name: account_closure account_closure_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_closure
    ADD CONSTRAINT account_closure_pkey PRIMARY KEY (user_id);


--
-- Name: agent_catalog agent_catalog_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_catalog
    ADD CONSTRAINT agent_catalog_pkey PRIMARY KEY (key);


--
-- Name: agent_definitions agent_definitions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_definitions
    ADD CONSTRAINT agent_definitions_pkey PRIMARY KEY (id);


--
-- Name: agent_seed_failures agent_seed_failures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_seed_failures
    ADD CONSTRAINT agent_seed_failures_pkey PRIMARY KEY (id);


--
-- Name: agent_versions agent_versions_agent_definition_id_version_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_versions
    ADD CONSTRAINT agent_versions_agent_definition_id_version_key UNIQUE (agent_definition_id, version);


--
-- Name: agent_versions agent_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_versions
    ADD CONSTRAINT agent_versions_pkey PRIMARY KEY (id);


--
-- Name: approvals approvals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_pkey PRIMARY KEY (id);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);


--
-- Name: benchmark_cases benchmark_cases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benchmark_cases
    ADD CONSTRAINT benchmark_cases_pkey PRIMARY KEY (id);


--
-- Name: benchmark_runs benchmark_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benchmark_runs
    ADD CONSTRAINT benchmark_runs_pkey PRIMARY KEY (id);


--
-- Name: blocked_phones blocked_phones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocked_phones
    ADD CONSTRAINT blocked_phones_pkey PRIMARY KEY (id);


--
-- Name: brain_suggestions brain_suggestions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brain_suggestions
    ADD CONSTRAINT brain_suggestions_pkey PRIMARY KEY (id);


--
-- Name: brain_suggestions brain_suggestions_run_stage_field_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brain_suggestions
    ADD CONSTRAINT brain_suggestions_run_stage_field_key UNIQUE (run_stage_id, field_key);


--
-- Name: brand_brain_conflicts brand_brain_conflicts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_conflicts
    ADD CONSTRAINT brand_brain_conflicts_pkey PRIMARY KEY (id);


--
-- Name: brand_brain_field_defs brand_brain_field_defs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_field_defs
    ADD CONSTRAINT brand_brain_field_defs_pkey PRIMARY KEY (id);


--
-- Name: brand_brain_field_defs brand_brain_field_defs_section_key_field_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_field_defs
    ADD CONSTRAINT brand_brain_field_defs_section_key_field_key_key UNIQUE (section_key, field_key);


--
-- Name: brand_brain_fields brand_brain_fields_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_fields
    ADD CONSTRAINT brand_brain_fields_pkey PRIMARY KEY (id);


--
-- Name: brand_brain_fields brand_brain_fields_project_id_section_key_field_key_item_ke_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_fields
    ADD CONSTRAINT brand_brain_fields_project_id_section_key_field_key_item_ke_key UNIQUE (project_id, section_key, field_key, item_key);


--
-- Name: brand_brain_proposals brand_brain_proposals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_proposals
    ADD CONSTRAINT brand_brain_proposals_pkey PRIMARY KEY (id);


--
-- Name: brand_brain_sections brand_brain_sections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_sections
    ADD CONSTRAINT brand_brain_sections_pkey PRIMARY KEY (key);


--
-- Name: brand_brain_versions brand_brain_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_versions
    ADD CONSTRAINT brand_brain_versions_pkey PRIMARY KEY (id);


--
-- Name: brand_brain_versions brand_brain_versions_project_id_version_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_versions
    ADD CONSTRAINT brand_brain_versions_project_id_version_key UNIQUE (project_id, version);


--
-- Name: ceo_memory ceo_memory_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ceo_memory
    ADD CONSTRAINT ceo_memory_pkey PRIMARY KEY (id);


--
-- Name: clients clients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clients
    ADD CONSTRAINT clients_pkey PRIMARY KEY (id);


--
-- Name: copy_drafts copy_drafts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.copy_drafts
    ADD CONSTRAINT copy_drafts_pkey PRIMARY KEY (id);


--
-- Name: coupon_redemptions coupon_redemptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_pkey PRIMARY KEY (id);


--
-- Name: coupons coupons_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_pkey PRIMARY KEY (id);


--
-- Name: customer_segments customer_segments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_segments
    ADD CONSTRAINT customer_segments_pkey PRIMARY KEY (id);


--
-- Name: experiment_variants experiment_variants_experiment_id_label_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.experiment_variants
    ADD CONSTRAINT experiment_variants_experiment_id_label_key UNIQUE (experiment_id, label);


--
-- Name: experiment_variants experiment_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.experiment_variants
    ADD CONSTRAINT experiment_variants_pkey PRIMARY KEY (id);


--
-- Name: experiments experiments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.experiments
    ADD CONSTRAINT experiments_pkey PRIMARY KEY (id);


--
-- Name: feature_flags feature_flags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feature_flags
    ADD CONSTRAINT feature_flags_pkey PRIMARY KEY (key);


--
-- Name: frameworks frameworks_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.frameworks
    ADD CONSTRAINT frameworks_name_key UNIQUE (name);


--
-- Name: frameworks frameworks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.frameworks
    ADD CONSTRAINT frameworks_pkey PRIMARY KEY (id);


--
-- Name: hook_templates hook_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hook_templates
    ADD CONSTRAINT hook_templates_pkey PRIMARY KEY (id);


--
-- Name: jobs jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_pkey PRIMARY KEY (id);


--
-- Name: landing_brief_generations landing_brief_generations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_brief_generations
    ADD CONSTRAINT landing_brief_generations_pkey PRIMARY KEY (id);


--
-- Name: landing_brief_generations landing_brief_generations_workspace_id_cache_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_brief_generations
    ADD CONSTRAINT landing_brief_generations_workspace_id_cache_key_key UNIQUE (workspace_id, cache_key);


--
-- Name: landing_order_items landing_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_order_items
    ADD CONSTRAINT landing_order_items_pkey PRIMARY KEY (id);


--
-- Name: landing_orders landing_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_orders
    ADD CONSTRAINT landing_orders_pkey PRIMARY KEY (id);


--
-- Name: landing_orders_scope_audit landing_orders_scope_audit_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_orders_scope_audit
    ADD CONSTRAINT landing_orders_scope_audit_pkey PRIMARY KEY (id);


--
-- Name: landing_page_versions landing_page_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_page_versions
    ADD CONSTRAINT landing_page_versions_pkey PRIMARY KEY (id);


--
-- Name: landing_pages landing_pages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_pages
    ADD CONSTRAINT landing_pages_pkey PRIMARY KEY (id);


--
-- Name: landing_templates landing_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_templates
    ADD CONSTRAINT landing_templates_pkey PRIMARY KEY (id);


--
-- Name: layer_runs layer_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.layer_runs
    ADD CONSTRAINT layer_runs_pkey PRIMARY KEY (id);


--
-- Name: memberships memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_pkey PRIMARY KEY (workspace_id, user_id);


--
-- Name: notification_reads notification_reads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_reads
    ADD CONSTRAINT notification_reads_pkey PRIMARY KEY (notification_id, user_id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: order_contacts order_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_contacts
    ADD CONSTRAINT order_contacts_pkey PRIMARY KEY (order_id);


--
-- Name: order_counters order_counters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_counters
    ADD CONSTRAINT order_counters_pkey PRIMARY KEY (workspace_id);


--
-- Name: order_emails order_emails_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_emails
    ADD CONSTRAINT order_emails_pkey PRIMARY KEY (id);


--
-- Name: order_ips order_ips_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_ips
    ADD CONSTRAINT order_ips_pkey PRIMARY KEY (order_id);


--
-- Name: order_limit_events order_limit_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_limit_events
    ADD CONSTRAINT order_limit_events_pkey PRIMARY KEY (id);


--
-- Name: order_tracking_events order_tracking_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_tracking_events
    ADD CONSTRAINT order_tracking_events_pkey PRIMARY KEY (id);


--
-- Name: org_members org_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_members
    ADD CONSTRAINT org_members_pkey PRIMARY KEY (organization_id, user_id);


--
-- Name: organization_api_keys organization_api_keys_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_api_keys
    ADD CONSTRAINT organization_api_keys_hash_key UNIQUE (hash);


--
-- Name: organization_api_keys organization_api_keys_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_api_keys
    ADD CONSTRAINT organization_api_keys_pkey PRIMARY KEY (id);


--
-- Name: organization_flags organization_flags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_flags
    ADD CONSTRAINT organization_flags_pkey PRIMARY KEY (organization_id, flag_key);


--
-- Name: organization_settings organization_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_settings
    ADD CONSTRAINT organization_settings_pkey PRIMARY KEY (organization_id);


--
-- Name: organization_usage organization_usage_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_usage
    ADD CONSTRAINT organization_usage_pkey PRIMARY KEY (organization_id);


--
-- Name: organizations organizations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);


--
-- Name: peer_reviews peer_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.peer_reviews
    ADD CONSTRAINT peer_reviews_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (key);


--
-- Name: playbooks playbooks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.playbooks
    ADD CONSTRAINT playbooks_pkey PRIMARY KEY (id);


--
-- Name: plugin_runs plugin_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plugin_runs
    ADD CONSTRAINT plugin_runs_pkey PRIMARY KEY (id);


--
-- Name: plugins plugins_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plugins
    ADD CONSTRAINT plugins_pkey PRIMARY KEY (id);


--
-- Name: plugins plugins_workspace_id_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plugins
    ADD CONSTRAINT plugins_workspace_id_key_key UNIQUE (workspace_id, key);


--
-- Name: product_costs product_costs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_costs
    ADD CONSTRAINT product_costs_pkey PRIMARY KEY (id);


--
-- Name: project_assets project_assets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_assets
    ADD CONSTRAINT project_assets_pkey PRIMARY KEY (id);


--
-- Name: project_files project_files_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_files
    ADD CONSTRAINT project_files_pkey PRIMARY KEY (id);


--
-- Name: project_plans project_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_plans
    ADD CONSTRAINT project_plans_pkey PRIMARY KEY (id);


--
-- Name: projects projects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_pkey PRIMARY KEY (id);


--
-- Name: prompt_registry prompt_registry_kind_number_version_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompt_registry
    ADD CONSTRAINT prompt_registry_kind_number_version_key UNIQUE (kind, number, version);


--
-- Name: prompt_registry prompt_registry_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompt_registry
    ADD CONSTRAINT prompt_registry_pkey PRIMARY KEY (id);


--
-- Name: prompt_runs prompt_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompt_runs
    ADD CONSTRAINT prompt_runs_pkey PRIMARY KEY (id);


--
-- Name: purchase_order_items purchase_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_pkey PRIMARY KEY (id);


--
-- Name: purchase_orders purchase_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_pkey PRIMARY KEY (id);


--
-- Name: push_subscriptions push_subscriptions_endpoint_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint);


--
-- Name: push_subscriptions push_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id);


--
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (role_key, permission_key);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (key);


--
-- Name: run_stages run_stages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.run_stages
    ADD CONSTRAINT run_stages_pkey PRIMARY KEY (id);


--
-- Name: run_stages run_stages_run_id_stage_no_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.run_stages
    ADD CONSTRAINT run_stages_run_id_stage_no_key UNIQUE (run_id, stage_no);


--
-- Name: runs runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.runs
    ADD CONSTRAINT runs_pkey PRIMARY KEY (id);


--
-- Name: schedules schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_pkey PRIMARY KEY (id);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (id);


--
-- Name: settings settings_workspace_id_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_workspace_id_key_key UNIQUE (workspace_id, key);


--
-- Name: shipping_rates shipping_rates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_rates
    ADD CONSTRAINT shipping_rates_pkey PRIMARY KEY (id);


--
-- Name: shipping_rates shipping_rates_workspace_id_governorate_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_rates
    ADD CONSTRAINT shipping_rates_workspace_id_governorate_key UNIQUE (workspace_id, governorate);


--
-- Name: stage_calls stage_calls_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_calls
    ADD CONSTRAINT stage_calls_pkey PRIMARY KEY (id);


--
-- Name: stage_output_versions stage_output_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_output_versions
    ADD CONSTRAINT stage_output_versions_pkey PRIMARY KEY (id);


--
-- Name: stage_output_versions stage_output_versions_project_id_stage_no_kind_version_no_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_output_versions
    ADD CONSTRAINT stage_output_versions_project_id_stage_no_kind_version_no_key UNIQUE (project_id, stage_no, kind, version_no);


--
-- Name: stage_outputs stage_outputs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_outputs
    ADD CONSTRAINT stage_outputs_pkey PRIMARY KEY (id);


--
-- Name: stage_outputs stage_outputs_run_stage_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_outputs
    ADD CONSTRAINT stage_outputs_run_stage_id_key UNIQUE (run_stage_id);


--
-- Name: stock_movements stock_movements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_pkey PRIMARY KEY (id);


--
-- Name: store_carts store_carts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_carts
    ADD CONSTRAINT store_carts_pkey PRIMARY KEY (id);


--
-- Name: store_domains store_domains_domain_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_domains
    ADD CONSTRAINT store_domains_domain_key UNIQUE (domain);


--
-- Name: store_domains store_domains_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_domains
    ADD CONSTRAINT store_domains_pkey PRIMARY KEY (id);


--
-- Name: store_posts store_posts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_posts
    ADD CONSTRAINT store_posts_pkey PRIMARY KEY (id);


--
-- Name: store_products store_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_products
    ADD CONSTRAINT store_products_pkey PRIMARY KEY (id);


--
-- Name: store_return_items store_return_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_return_items
    ADD CONSTRAINT store_return_items_pkey PRIMARY KEY (id);


--
-- Name: store_returns store_returns_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_returns
    ADD CONSTRAINT store_returns_pkey PRIMARY KEY (id);


--
-- Name: store_reviews store_reviews_order_id_product_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_reviews
    ADD CONSTRAINT store_reviews_order_id_product_id_key UNIQUE (order_id, product_id);


--
-- Name: store_reviews store_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_reviews
    ADD CONSTRAINT store_reviews_pkey PRIMARY KEY (id);


--
-- Name: store_rules store_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_rules
    ADD CONSTRAINT store_rules_pkey PRIMARY KEY (workspace_id);


--
-- Name: store_shipping_rules store_shipping_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_shipping_rules
    ADD CONSTRAINT store_shipping_rules_pkey PRIMARY KEY (workspace_id);


--
-- Name: store_upsells store_upsells_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_upsells
    ADD CONSTRAINT store_upsells_pkey PRIMARY KEY (id);


--
-- Name: store_variants store_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_variants
    ADD CONSTRAINT store_variants_pkey PRIMARY KEY (id);


--
-- Name: telegram_bindings telegram_bindings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.telegram_bindings
    ADD CONSTRAINT telegram_bindings_pkey PRIMARY KEY (id);


--
-- Name: telegram_bindings telegram_bindings_workspace_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.telegram_bindings
    ADD CONSTRAINT telegram_bindings_workspace_id_key UNIQUE (workspace_id);


--
-- Name: vocab_values vocab_values_box_value_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vocab_values
    ADD CONSTRAINT vocab_values_box_value_key UNIQUE (box, value);


--
-- Name: vocab_values vocab_values_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vocab_values
    ADD CONSTRAINT vocab_values_pkey PRIMARY KEY (id);


--
-- Name: workflows workflows_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflows
    ADD CONSTRAINT workflows_pkey PRIMARY KEY (id);


--
-- Name: workspace_invites workspace_invites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_invites
    ADD CONSTRAINT workspace_invites_pkey PRIMARY KEY (id);


--
-- Name: workspaces workspaces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_pkey PRIMARY KEY (id);


--
-- Name: agent_definitions_category_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX agent_definitions_category_idx ON public.agent_definitions USING btree (workspace_id, category) WHERE (deleted_at IS NULL);


--
-- Name: agent_definitions_ws_key_live; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX agent_definitions_ws_key_live ON public.agent_definitions USING btree (workspace_id, key) WHERE (deleted_at IS NULL);


--
-- Name: agent_definitions_ws_key_live_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX agent_definitions_ws_key_live_uidx ON public.agent_definitions USING btree (workspace_id, key) WHERE (deleted_at IS NULL);


--
-- Name: agent_definitions_ws_order_live; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX agent_definitions_ws_order_live ON public.agent_definitions USING btree (workspace_id, order_no) WHERE (deleted_at IS NULL);


--
-- Name: agent_versions_one_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX agent_versions_one_active ON public.agent_versions USING btree (agent_definition_id) WHERE is_active;


--
-- Name: approvals_ws_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX approvals_ws_status_idx ON public.approvals USING btree (workspace_id, status) WHERE (deleted_at IS NULL);


--
-- Name: audit_log_organization_id_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_organization_id_at_idx ON public.audit_log USING btree (organization_id, at);


--
-- Name: audit_log_ws_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_ws_at_idx ON public.audit_log USING btree (workspace_id, at DESC);


--
-- Name: benchmark_cases_kind_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX benchmark_cases_kind_idx ON public.benchmark_cases USING btree (workspace_id, kind);


--
-- Name: benchmark_runs_case_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX benchmark_runs_case_idx ON public.benchmark_runs USING btree (case_id, created_at DESC);


--
-- Name: blocked_phones_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX blocked_phones_unique ON public.blocked_phones USING btree (workspace_id, phone);


--
-- Name: blocked_phones_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX blocked_phones_ws_idx ON public.blocked_phones USING btree (workspace_id, blocked_at DESC);


--
-- Name: brain_suggestions_run_stage_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX brain_suggestions_run_stage_idx ON public.brain_suggestions USING btree (run_stage_id);


--
-- Name: brain_suggestions_ws_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX brain_suggestions_ws_status_idx ON public.brain_suggestions USING btree (workspace_id, status, created_at DESC);


--
-- Name: brand_brain_fields_organization_id_project_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX brand_brain_fields_organization_id_project_id_idx ON public.brand_brain_fields USING btree (organization_id, project_id);


--
-- Name: brand_brain_proposals_one_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX brand_brain_proposals_one_pending ON public.brand_brain_proposals USING btree (project_id, field) WHERE (status = 'pending'::public.approval_status);


--
-- Name: brand_brain_proposals_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX brand_brain_proposals_project_idx ON public.brand_brain_proposals USING btree (project_id, status, proposed_at DESC);


--
-- Name: brand_brain_versions_organization_id_project_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX brand_brain_versions_organization_id_project_id_idx ON public.brand_brain_versions USING btree (organization_id, project_id);


--
-- Name: ceo_memory_kind_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ceo_memory_kind_idx ON public.ceo_memory USING btree (workspace_id, kind, status);


--
-- Name: clients_organization_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX clients_organization_id_idx ON public.clients USING btree (organization_id);


--
-- Name: copy_drafts_combination_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX copy_drafts_combination_idx ON public.copy_drafts USING btree (project_id, combination);


--
-- Name: copy_drafts_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX copy_drafts_project_idx ON public.copy_drafts USING btree (project_id, created_at DESC);


--
-- Name: coupon_redemptions_coupon_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX coupon_redemptions_coupon_idx ON public.coupon_redemptions USING btree (coupon_id, created_at DESC);


--
-- Name: coupon_redemptions_phone_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX coupon_redemptions_phone_idx ON public.coupon_redemptions USING btree (coupon_id, phone);


--
-- Name: coupon_redemptions_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX coupon_redemptions_workspace_idx ON public.coupon_redemptions USING btree (workspace_id, created_at DESC);


--
-- Name: coupons_workspace_active_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX coupons_workspace_active_idx ON public.coupons USING btree (workspace_id, active, created_at DESC);


--
-- Name: coupons_workspace_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX coupons_workspace_code_idx ON public.coupons USING btree (workspace_id, upper(code));


--
-- Name: customer_segments_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX customer_segments_name_idx ON public.customer_segments USING btree (workspace_id, lower(name));


--
-- Name: customer_segments_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_segments_ws_idx ON public.customer_segments USING btree (workspace_id, created_at DESC);


--
-- Name: experiment_variants_experiment_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX experiment_variants_experiment_idx ON public.experiment_variants USING btree (experiment_id);


--
-- Name: experiments_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX experiments_project_idx ON public.experiments USING btree (project_id, created_at DESC) WHERE (deleted_at IS NULL);


--
-- Name: hook_templates_sections_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hook_templates_sections_idx ON public.hook_templates USING gin (sections);


--
-- Name: hook_templates_shape_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hook_templates_shape_idx ON public.hook_templates USING btree (shape);


--
-- Name: hook_templates_slots_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hook_templates_slots_idx ON public.hook_templates USING btree (slots);


--
-- Name: idx_agent_definitions_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_definitions_organization_id ON public.agent_definitions USING btree (organization_id);


--
-- Name: idx_agent_versions_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_versions_organization_id ON public.agent_versions USING btree (organization_id);


--
-- Name: idx_agent_versions_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_agent_versions_workspace_id ON public.agent_versions USING btree (workspace_id);


--
-- Name: idx_approvals_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_created_by ON public.approvals USING btree (created_by);


--
-- Name: idx_approvals_decided_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_decided_by ON public.approvals USING btree (decided_by);


--
-- Name: idx_approvals_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_organization_id ON public.approvals USING btree (organization_id);


--
-- Name: idx_approvals_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_project_id ON public.approvals USING btree (project_id);


--
-- Name: idx_approvals_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_workspace_id ON public.approvals USING btree (workspace_id);


--
-- Name: idx_benchmark_cases_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_benchmark_cases_created_by ON public.benchmark_cases USING btree (created_by);


--
-- Name: idx_benchmark_cases_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_benchmark_cases_organization_id ON public.benchmark_cases USING btree (organization_id);


--
-- Name: idx_benchmark_cases_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_benchmark_cases_project_id ON public.benchmark_cases USING btree (project_id);


--
-- Name: idx_benchmark_runs_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_benchmark_runs_organization_id ON public.benchmark_runs USING btree (organization_id);


--
-- Name: idx_benchmark_runs_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_benchmark_runs_workspace_id ON public.benchmark_runs USING btree (workspace_id);


--
-- Name: idx_blocked_phones_blocked_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_blocked_phones_blocked_by ON public.blocked_phones USING btree (blocked_by);


--
-- Name: idx_blocked_phones_source_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_blocked_phones_source_order_id ON public.blocked_phones USING btree (source_order_id);


--
-- Name: idx_brand_brain_conflicts_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_conflicts_created_by ON public.brand_brain_conflicts USING btree (created_by);


--
-- Name: idx_brand_brain_conflicts_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_conflicts_organization_id ON public.brand_brain_conflicts USING btree (organization_id);


--
-- Name: idx_brand_brain_conflicts_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_conflicts_project_id ON public.brand_brain_conflicts USING btree (project_id);


--
-- Name: idx_brand_brain_conflicts_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_conflicts_workspace_id ON public.brand_brain_conflicts USING btree (workspace_id);


--
-- Name: idx_brand_brain_fields_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_fields_created_by ON public.brand_brain_fields USING btree (created_by);


--
-- Name: idx_brand_brain_fields_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_fields_workspace_id ON public.brand_brain_fields USING btree (workspace_id);


--
-- Name: idx_brand_brain_proposals_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_proposals_created_by ON public.brand_brain_proposals USING btree (created_by);


--
-- Name: idx_brand_brain_proposals_decided_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_proposals_decided_by ON public.brand_brain_proposals USING btree (decided_by);


--
-- Name: idx_brand_brain_proposals_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_proposals_organization_id ON public.brand_brain_proposals USING btree (organization_id);


--
-- Name: idx_brand_brain_proposals_run_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_proposals_run_id ON public.brand_brain_proposals USING btree (run_id);


--
-- Name: idx_brand_brain_proposals_run_stage_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_proposals_run_stage_id ON public.brand_brain_proposals USING btree (run_stage_id);


--
-- Name: idx_brand_brain_proposals_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_proposals_workspace_id ON public.brand_brain_proposals USING btree (workspace_id);


--
-- Name: idx_brand_brain_versions_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_versions_created_by ON public.brand_brain_versions USING btree (created_by);


--
-- Name: idx_brand_brain_versions_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_brand_brain_versions_workspace_id ON public.brand_brain_versions USING btree (workspace_id);


--
-- Name: idx_ceo_memory_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ceo_memory_created_by ON public.ceo_memory USING btree (created_by);


--
-- Name: idx_ceo_memory_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ceo_memory_organization_id ON public.ceo_memory USING btree (organization_id);


--
-- Name: idx_ceo_memory_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ceo_memory_project_id ON public.ceo_memory USING btree (project_id);


--
-- Name: idx_clients_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_clients_created_by ON public.clients USING btree (created_by);


--
-- Name: idx_clients_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_clients_workspace_id ON public.clients USING btree (workspace_id);


--
-- Name: idx_copy_drafts_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_copy_drafts_organization_id ON public.copy_drafts USING btree (organization_id);


--
-- Name: idx_copy_drafts_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_copy_drafts_workspace_id ON public.copy_drafts USING btree (workspace_id);


--
-- Name: idx_coupon_redemptions_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_coupon_redemptions_order_id ON public.coupon_redemptions USING btree (order_id);


--
-- Name: idx_experiment_variants_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_experiment_variants_organization_id ON public.experiment_variants USING btree (organization_id);


--
-- Name: idx_experiment_variants_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_experiment_variants_workspace_id ON public.experiment_variants USING btree (workspace_id);


--
-- Name: idx_experiments_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_experiments_organization_id ON public.experiments USING btree (organization_id);


--
-- Name: idx_experiments_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_experiments_workspace_id ON public.experiments USING btree (workspace_id);


--
-- Name: idx_frameworks_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_frameworks_organization_id ON public.frameworks USING btree (organization_id);


--
-- Name: idx_frameworks_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_frameworks_workspace_id ON public.frameworks USING btree (workspace_id);


--
-- Name: idx_jobs_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_jobs_created_by ON public.jobs USING btree (created_by);


--
-- Name: idx_jobs_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_jobs_organization_id ON public.jobs USING btree (organization_id);


--
-- Name: idx_jobs_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_jobs_project_id ON public.jobs USING btree (project_id);


--
-- Name: idx_jobs_run_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_jobs_run_id ON public.jobs USING btree (run_id);


--
-- Name: idx_landing_orders_landing_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_landing_orders_landing_id ON public.landing_orders USING btree (landing_id);


--
-- Name: idx_landing_orders_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_landing_orders_product_id ON public.landing_orders USING btree (product_id);


--
-- Name: idx_landing_orders_spam_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_landing_orders_spam_by ON public.landing_orders USING btree (spam_by);


--
-- Name: idx_landing_pages_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_landing_pages_organization_id ON public.landing_pages USING btree (organization_id);


--
-- Name: idx_landing_pages_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_landing_pages_workspace_id ON public.landing_pages USING btree (workspace_id);


--
-- Name: idx_landing_templates_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_landing_templates_organization_id ON public.landing_templates USING btree (organization_id);


--
-- Name: idx_landing_templates_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_landing_templates_project_id ON public.landing_templates USING btree (project_id);


--
-- Name: idx_layer_runs_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_layer_runs_organization_id ON public.layer_runs USING btree (organization_id);


--
-- Name: idx_layer_runs_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_layer_runs_workspace_id ON public.layer_runs USING btree (workspace_id);


--
-- Name: idx_memberships_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_memberships_created_by ON public.memberships USING btree (created_by);


--
-- Name: idx_memberships_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_memberships_organization_id ON public.memberships USING btree (organization_id);


--
-- Name: idx_memberships_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_memberships_user_id ON public.memberships USING btree (user_id);


--
-- Name: idx_notifications_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_organization_id ON public.notifications USING btree (organization_id);


--
-- Name: idx_notifications_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_project_id ON public.notifications USING btree (project_id);


--
-- Name: idx_notifications_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_workspace_id ON public.notifications USING btree (workspace_id);


--
-- Name: idx_order_tracking_events_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_tracking_events_created_by ON public.order_tracking_events USING btree (created_by);


--
-- Name: idx_order_tracking_events_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_order_tracking_events_workspace_id ON public.order_tracking_events USING btree (workspace_id);


--
-- Name: idx_org_members_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_created_by ON public.org_members USING btree (created_by);


--
-- Name: idx_org_members_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_org_members_user_id ON public.org_members USING btree (user_id);


--
-- Name: idx_organization_flags_flag_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_organization_flags_flag_key ON public.organization_flags USING btree (flag_key);


--
-- Name: idx_organizations_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_organizations_created_by ON public.organizations USING btree (created_by);


--
-- Name: idx_organizations_owner_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_organizations_owner_id ON public.organizations USING btree (owner_id);


--
-- Name: idx_peer_reviews_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_peer_reviews_organization_id ON public.peer_reviews USING btree (organization_id);


--
-- Name: idx_peer_reviews_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_peer_reviews_project_id ON public.peer_reviews USING btree (project_id);


--
-- Name: idx_peer_reviews_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_peer_reviews_workspace_id ON public.peer_reviews USING btree (workspace_id);


--
-- Name: idx_playbooks_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_playbooks_created_by ON public.playbooks USING btree (created_by);


--
-- Name: idx_playbooks_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_playbooks_organization_id ON public.playbooks USING btree (organization_id);


--
-- Name: idx_playbooks_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_playbooks_project_id ON public.playbooks USING btree (project_id);


--
-- Name: idx_plugin_runs_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_plugin_runs_organization_id ON public.plugin_runs USING btree (organization_id);


--
-- Name: idx_plugin_runs_run_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_plugin_runs_run_id ON public.plugin_runs USING btree (run_id);


--
-- Name: idx_plugin_runs_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_plugin_runs_workspace_id ON public.plugin_runs USING btree (workspace_id);


--
-- Name: idx_plugins_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_plugins_organization_id ON public.plugins USING btree (organization_id);


--
-- Name: idx_project_assets_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_assets_organization_id ON public.project_assets USING btree (organization_id);


--
-- Name: idx_project_assets_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_assets_workspace_id ON public.project_assets USING btree (workspace_id);


--
-- Name: idx_project_files_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_files_created_by ON public.project_files USING btree (created_by);


--
-- Name: idx_project_files_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_files_organization_id ON public.project_files USING btree (organization_id);


--
-- Name: idx_project_files_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_files_project_id ON public.project_files USING btree (project_id);


--
-- Name: idx_project_files_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_files_workspace_id ON public.project_files USING btree (workspace_id);


--
-- Name: idx_project_plans_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_plans_organization_id ON public.project_plans USING btree (organization_id);


--
-- Name: idx_projects_client_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_projects_client_id ON public.projects USING btree (client_id);


--
-- Name: idx_projects_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_projects_created_by ON public.projects USING btree (created_by);


--
-- Name: idx_projects_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_projects_workspace_id ON public.projects USING btree (workspace_id);


--
-- Name: idx_prompt_registry_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_prompt_registry_organization_id ON public.prompt_registry USING btree (organization_id);


--
-- Name: idx_prompt_registry_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_prompt_registry_workspace_id ON public.prompt_registry USING btree (workspace_id);


--
-- Name: idx_prompt_runs_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_prompt_runs_created_by ON public.prompt_runs USING btree (created_by);


--
-- Name: idx_prompt_runs_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_prompt_runs_organization_id ON public.prompt_runs USING btree (organization_id);


--
-- Name: idx_prompt_runs_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_prompt_runs_workspace_id ON public.prompt_runs USING btree (workspace_id);


--
-- Name: idx_purchase_order_items_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_order_items_product_id ON public.purchase_order_items USING btree (product_id);


--
-- Name: idx_purchase_order_items_variant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_order_items_variant_id ON public.purchase_order_items USING btree (variant_id);


--
-- Name: idx_push_subscriptions_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_push_subscriptions_user_id ON public.push_subscriptions USING btree (user_id);


--
-- Name: idx_role_permissions_permission_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_role_permissions_permission_key ON public.role_permissions USING btree (permission_key);


--
-- Name: idx_run_stages_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_stages_organization_id ON public.run_stages USING btree (organization_id);


--
-- Name: idx_run_stages_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_run_stages_workspace_id ON public.run_stages USING btree (workspace_id);


--
-- Name: idx_runs_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_runs_organization_id ON public.runs USING btree (organization_id);


--
-- Name: idx_runs_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_runs_workspace_id ON public.runs USING btree (workspace_id);


--
-- Name: idx_schedules_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedules_created_by ON public.schedules USING btree (created_by);


--
-- Name: idx_schedules_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedules_organization_id ON public.schedules USING btree (organization_id);


--
-- Name: idx_schedules_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedules_project_id ON public.schedules USING btree (project_id);


--
-- Name: idx_schedules_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedules_workspace_id ON public.schedules USING btree (workspace_id);


--
-- Name: idx_settings_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_settings_created_by ON public.settings USING btree (created_by);


--
-- Name: idx_settings_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_settings_organization_id ON public.settings USING btree (organization_id);


--
-- Name: idx_stage_calls_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stage_calls_organization_id ON public.stage_calls USING btree (organization_id);


--
-- Name: idx_stage_calls_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stage_calls_workspace_id ON public.stage_calls USING btree (workspace_id);


--
-- Name: idx_stage_output_versions_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stage_output_versions_organization_id ON public.stage_output_versions USING btree (organization_id);


--
-- Name: idx_stage_output_versions_run_stage_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stage_output_versions_run_stage_id ON public.stage_output_versions USING btree (run_stage_id);


--
-- Name: idx_stage_output_versions_source_version_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stage_output_versions_source_version_id ON public.stage_output_versions USING btree (source_version_id);


--
-- Name: idx_stage_output_versions_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stage_output_versions_workspace_id ON public.stage_output_versions USING btree (workspace_id);


--
-- Name: idx_stage_outputs_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stage_outputs_organization_id ON public.stage_outputs USING btree (organization_id);


--
-- Name: idx_stage_outputs_workspace_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stage_outputs_workspace_id ON public.stage_outputs USING btree (workspace_id);


--
-- Name: idx_stock_movements_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_movements_product_id ON public.stock_movements USING btree (product_id);


--
-- Name: idx_stock_movements_variant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_stock_movements_variant_id ON public.stock_movements USING btree (variant_id);


--
-- Name: idx_store_carts_recovered_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_carts_recovered_order_id ON public.store_carts USING btree (recovered_order_id);


--
-- Name: idx_store_carts_store_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_carts_store_id ON public.store_carts USING btree (store_id);


--
-- Name: idx_store_return_items_product_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_return_items_product_id ON public.store_return_items USING btree (product_id);


--
-- Name: idx_store_return_items_variant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_store_return_items_variant_id ON public.store_return_items USING btree (variant_id);


--
-- Name: idx_workflows_organization_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_workflows_organization_id ON public.workflows USING btree (organization_id);


--
-- Name: idx_workspace_invites_accepted_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_workspace_invites_accepted_by ON public.workspace_invites USING btree (accepted_by);


--
-- Name: idx_workspace_invites_invited_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_workspace_invites_invited_by ON public.workspace_invites USING btree (invited_by);


--
-- Name: idx_workspaces_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_workspaces_created_by ON public.workspaces USING btree (created_by);


--
-- Name: idx_workspaces_owner_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_workspaces_owner_id ON public.workspaces USING btree (owner_id);


--
-- Name: jobs_canceled_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX jobs_canceled_idx ON public.jobs USING btree (workspace_id, canceled_at DESC) WHERE (canceled_at IS NOT NULL);


--
-- Name: jobs_ready_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX jobs_ready_idx ON public.jobs USING btree (status, run_after, priority) WHERE (status = 'queued'::text);


--
-- Name: jobs_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX jobs_workspace_idx ON public.jobs USING btree (workspace_id, created_at DESC);


--
-- Name: landing_brief_generations_day_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_brief_generations_day_idx ON public.landing_brief_generations USING btree (workspace_id, created_at DESC);


--
-- Name: landing_order_items_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_order_items_order_idx ON public.landing_order_items USING btree (order_id);


--
-- Name: landing_order_items_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_order_items_product_idx ON public.landing_order_items USING btree (product_id);


--
-- Name: landing_order_items_variant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_order_items_variant_idx ON public.landing_order_items USING btree (variant_id);


--
-- Name: landing_order_items_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_order_items_workspace_idx ON public.landing_order_items USING btree (workspace_id);


--
-- Name: landing_orders_channel_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_orders_channel_idx ON public.landing_orders USING btree (workspace_id, channel, created_at DESC);


--
-- Name: landing_orders_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_orders_created_idx ON public.landing_orders USING btree (created_at DESC);


--
-- Name: landing_orders_no_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX landing_orders_no_unique ON public.landing_orders USING btree (workspace_id, order_no) WHERE (order_no IS NOT NULL);


--
-- Name: landing_orders_payment_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_orders_payment_idx ON public.landing_orders USING btree (workspace_id, payment_status);


--
-- Name: landing_orders_source_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_orders_source_idx ON public.landing_orders USING btree (workspace_id, source);


--
-- Name: landing_orders_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_orders_status_idx ON public.landing_orders USING btree (status, created_at DESC);


--
-- Name: landing_orders_variant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_orders_variant_idx ON public.landing_orders USING btree (variant_id);


--
-- Name: landing_orders_waybill_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX landing_orders_waybill_unique ON public.landing_orders USING btree (workspace_id, waybill_no) WHERE (waybill_no IS NOT NULL);


--
-- Name: landing_orders_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_orders_workspace_idx ON public.landing_orders USING btree (workspace_id, created_at DESC);


--
-- Name: landing_orders_ws_phone_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_orders_ws_phone_created_idx ON public.landing_orders USING btree (workspace_id, phone, created_at DESC);


--
-- Name: landing_orders_ws_phonekey_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_orders_ws_phonekey_idx ON public.landing_orders USING btree (workspace_id, public.phone_key(phone));


--
-- Name: landing_page_versions_page_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_page_versions_page_idx ON public.landing_page_versions USING btree (page_id, written_at DESC);


--
-- Name: landing_page_versions_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_page_versions_workspace_idx ON public.landing_page_versions USING btree (workspace_id, written_at DESC);


--
-- Name: landing_pages_archived_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_pages_archived_idx ON public.landing_pages USING btree (workspace_id, archived_at DESC) WHERE (archived_at IS NOT NULL);


--
-- Name: landing_pages_live_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_pages_live_idx ON public.landing_pages USING btree (workspace_id, created_at DESC) WHERE (archived_at IS NULL);


--
-- Name: landing_pages_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_pages_project_idx ON public.landing_pages USING btree (project_id, created_at DESC);


--
-- Name: landing_pages_slug_global_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX landing_pages_slug_global_uniq ON public.landing_pages USING btree (slug) WHERE ((slug IS NOT NULL) AND (archived_at IS NULL));


--
-- Name: landing_pages_slug_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX landing_pages_slug_uniq ON public.landing_pages USING btree (lower(btrim((body ->> 'slug'::text)))) WHERE (((body ->> 'slug'::text) IS NOT NULL) AND (archived_at IS NULL));


--
-- Name: landing_templates_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX landing_templates_ws_idx ON public.landing_templates USING btree (workspace_id, created_at DESC);


--
-- Name: layer_runs_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX layer_runs_project_idx ON public.layer_runs USING btree (project_id, layer, created_at DESC);


--
-- Name: notification_reads_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notification_reads_user_idx ON public.notification_reads USING btree (user_id, read_at DESC);


--
-- Name: notifications_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notifications_user_idx ON public.notifications USING btree (user_id, status, created_at DESC);


--
-- Name: order_contacts_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_contacts_workspace_idx ON public.order_contacts USING btree (workspace_id);


--
-- Name: order_emails_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_emails_order_idx ON public.order_emails USING btree (order_id, sent_at DESC);


--
-- Name: order_emails_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_emails_ws_idx ON public.order_emails USING btree (workspace_id, sent_at DESC);


--
-- Name: order_ips_ip_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_ips_ip_idx ON public.order_ips USING btree (workspace_id, ip);


--
-- Name: order_ips_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_ips_workspace_idx ON public.order_ips USING btree (workspace_id);


--
-- Name: order_tracking_events_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_tracking_events_order_idx ON public.order_tracking_events USING btree (order_id, happened_at DESC);


--
-- Name: organization_api_keys_org_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX organization_api_keys_org_idx ON public.organization_api_keys USING btree (organization_id, created_at DESC);


--
-- Name: organization_settings_active_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX organization_settings_active_project_idx ON public.organization_settings USING btree (active_project_id);


--
-- Name: peer_reviews_run_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX peer_reviews_run_idx ON public.peer_reviews USING btree (run_id, created_at DESC);


--
-- Name: playbooks_kind_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX playbooks_kind_idx ON public.playbooks USING btree (workspace_id, kind, status);


--
-- Name: plugin_runs_plugin_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plugin_runs_plugin_idx ON public.plugin_runs USING btree (plugin_id, created_at DESC);


--
-- Name: plugins_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX plugins_workspace_idx ON public.plugins USING btree (workspace_id) WHERE (deleted_at IS NULL);


--
-- Name: product_costs_product_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX product_costs_product_uidx ON public.product_costs USING btree (product_id) WHERE (product_id IS NOT NULL);


--
-- Name: product_costs_variant_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX product_costs_variant_uidx ON public.product_costs USING btree (variant_id) WHERE (variant_id IS NOT NULL);


--
-- Name: product_costs_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_costs_workspace_idx ON public.product_costs USING btree (workspace_id);


--
-- Name: project_assets_lineage_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX project_assets_lineage_idx ON public.project_assets USING btree (parent_asset_id);


--
-- Name: project_assets_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX project_assets_project_idx ON public.project_assets USING btree (project_id, created_at DESC);


--
-- Name: project_plans_one_approved; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX project_plans_one_approved ON public.project_plans USING btree (project_id) WHERE (status = 'approved'::text);


--
-- Name: project_plans_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX project_plans_project_idx ON public.project_plans USING btree (project_id, created_at DESC);


--
-- Name: project_plans_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX project_plans_ws_idx ON public.project_plans USING btree (workspace_id, created_at DESC);


--
-- Name: projects_organization_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX projects_organization_id_idx ON public.projects USING btree (organization_id);


--
-- Name: projects_ws_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX projects_ws_status_idx ON public.projects USING btree (workspace_id, status) WHERE (deleted_at IS NULL);


--
-- Name: prompt_runs_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prompt_runs_project_idx ON public.prompt_runs USING btree (project_id, created_at DESC);


--
-- Name: purchase_order_items_po_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX purchase_order_items_po_idx ON public.purchase_order_items USING btree (purchase_order_id);


--
-- Name: purchase_orders_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX purchase_orders_ws_idx ON public.purchase_orders USING btree (workspace_id, created_at DESC);


--
-- Name: push_subscriptions_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX push_subscriptions_workspace_idx ON public.push_subscriptions USING btree (workspace_id);


--
-- Name: run_stages_run_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX run_stages_run_status_idx ON public.run_stages USING btree (run_id, status);


--
-- Name: runs_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX runs_project_idx ON public.runs USING btree (project_id, created_at DESC);


--
-- Name: runs_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX runs_status_idx ON public.runs USING btree (status) WHERE (deleted_at IS NULL);


--
-- Name: schedules_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX schedules_due_idx ON public.schedules USING btree (enabled, next_run_at);


--
-- Name: shipping_rates_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX shipping_rates_workspace_idx ON public.shipping_rates USING btree (workspace_id);


--
-- Name: stage_calls_run_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stage_calls_run_idx ON public.stage_calls USING btree (run_id, created_at);


--
-- Name: stage_calls_stage_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stage_calls_stage_idx ON public.stage_calls USING btree (run_stage_id);


--
-- Name: stage_calls_version_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stage_calls_version_idx ON public.stage_calls USING btree (agent_version_id, outcome);


--
-- Name: stage_output_versions_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stage_output_versions_project_idx ON public.stage_output_versions USING btree (project_id, stage_no, kind, version_no DESC);


--
-- Name: stage_output_versions_run_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stage_output_versions_run_idx ON public.stage_output_versions USING btree (run_id);


--
-- Name: stage_outputs_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stage_outputs_project_idx ON public.stage_outputs USING btree (project_id, created_at DESC);


--
-- Name: stock_movements_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stock_movements_order_idx ON public.stock_movements USING btree (ref_order_id);


--
-- Name: stock_movements_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX stock_movements_ws_idx ON public.stock_movements USING btree (workspace_id, created_at DESC);


--
-- Name: store_carts_recent_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_carts_recent_idx ON public.store_carts USING btree (workspace_id, last_seen_at DESC);


--
-- Name: store_carts_token_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX store_carts_token_idx ON public.store_carts USING btree (workspace_id, token);


--
-- Name: store_domains_store_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_domains_store_idx ON public.store_domains USING btree (store_id);


--
-- Name: store_domains_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_domains_ws_idx ON public.store_domains USING btree (workspace_id);


--
-- Name: store_posts_live_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_posts_live_idx ON public.store_posts USING btree (workspace_id, published_at DESC) WHERE (status = 'published'::text);


--
-- Name: store_posts_slug_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX store_posts_slug_idx ON public.store_posts USING btree (workspace_id, lower(slug));


--
-- Name: store_posts_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_posts_ws_idx ON public.store_posts USING btree (workspace_id, created_at DESC);


--
-- Name: store_products_live_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_products_live_idx ON public.store_products USING btree (workspace_id) WHERE (deleted_at IS NULL);


--
-- Name: store_products_workspace_external_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX store_products_workspace_external_idx ON public.store_products USING btree (workspace_id, external_id) WHERE (external_id IS NOT NULL);


--
-- Name: store_products_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_products_workspace_idx ON public.store_products USING btree (workspace_id, active, name);


--
-- Name: store_return_items_return_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_return_items_return_idx ON public.store_return_items USING btree (return_id);


--
-- Name: store_returns_one_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX store_returns_one_active ON public.store_returns USING btree (order_id) WHERE (status = ANY (ARRAY['requested'::text, 'approved'::text, 'received'::text, 'refunded'::text]));


--
-- Name: store_returns_open_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_returns_open_idx ON public.store_returns USING btree (workspace_id) WHERE (status = ANY (ARRAY['requested'::text, 'approved'::text]));


--
-- Name: store_returns_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_returns_order_idx ON public.store_returns USING btree (order_id);


--
-- Name: store_returns_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_returns_workspace_idx ON public.store_returns USING btree (workspace_id, created_at DESC);


--
-- Name: store_reviews_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_reviews_product_idx ON public.store_reviews USING btree (product_id, status, created_at DESC);


--
-- Name: store_reviews_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_reviews_workspace_idx ON public.store_reviews USING btree (workspace_id, created_at DESC);


--
-- Name: store_upsells_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_upsells_product_idx ON public.store_upsells USING btree (workspace_id, product_id, place, "position");


--
-- Name: store_upsells_unique_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX store_upsells_unique_idx ON public.store_upsells USING btree (product_id, upsell_id, place);


--
-- Name: store_upsells_upsell_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_upsells_upsell_idx ON public.store_upsells USING btree (upsell_id);


--
-- Name: store_variants_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_variants_product_idx ON public.store_variants USING btree (product_id, "position");


--
-- Name: store_variants_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX store_variants_workspace_idx ON public.store_variants USING btree (workspace_id);


--
-- Name: vocab_values_box_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX vocab_values_box_idx ON public.vocab_values USING btree (box, hits DESC);


--
-- Name: workflows_one_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX workflows_one_active ON public.workflows USING btree (project_id) WHERE ((status = 'active'::text) AND (project_id IS NOT NULL));


--
-- Name: workflows_project_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workflows_project_idx ON public.workflows USING btree (project_id, updated_at DESC);


--
-- Name: workflows_ws_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workflows_ws_idx ON public.workflows USING btree (workspace_id, updated_at DESC);


--
-- Name: workspace_invites_one_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX workspace_invites_one_pending ON public.workspace_invites USING btree (workspace_id, lower(email)) WHERE (status = 'pending'::text);


--
-- Name: workspace_invites_token_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX workspace_invites_token_idx ON public.workspace_invites USING btree (token);


--
-- Name: workspace_invites_workspace_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workspace_invites_workspace_idx ON public.workspace_invites USING btree (workspace_id, status, created_at DESC);


--
-- Name: workspaces_organization_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workspaces_organization_id_idx ON public.workspaces USING btree (organization_id);


--
-- Name: coupons audit_coupons; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_coupons AFTER INSERT OR DELETE OR UPDATE ON public.coupons FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();


--
-- Name: landing_orders audit_landing_orders; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_landing_orders AFTER UPDATE ON public.landing_orders FOR EACH ROW WHEN (((old.status IS DISTINCT FROM new.status) OR (old.payment_status IS DISTINCT FROM new.payment_status) OR (old.total IS DISTINCT FROM new.total) OR (old.unit_price IS DISTINCT FROM new.unit_price) OR (old.quantity IS DISTINCT FROM new.quantity) OR (old.discount IS DISTINCT FROM new.discount) OR (old.fee IS DISTINCT FROM new.fee) OR (old.shipping IS DISTINCT FROM new.shipping))) EXECUTE FUNCTION public.audit_row_change();


--
-- Name: landing_pages audit_landing_pages; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_landing_pages AFTER INSERT OR DELETE OR UPDATE ON public.landing_pages FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();


--
-- Name: memberships audit_memberships; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_memberships AFTER INSERT OR DELETE OR UPDATE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();


--
-- Name: audit_log audit_no_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_no_update BEFORE DELETE OR UPDATE ON public.audit_log FOR EACH ROW EXECUTE FUNCTION public.forbid_audit_mutation();


--
-- Name: settings audit_settings; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_settings AFTER INSERT OR DELETE OR UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();


--
-- Name: store_products audit_store_products; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_store_products AFTER INSERT OR DELETE OR UPDATE ON public.store_products FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();


--
-- Name: store_returns audit_store_returns; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_store_returns AFTER INSERT OR DELETE OR UPDATE ON public.store_returns FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();


--
-- Name: store_rules audit_store_rules; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_store_rules AFTER INSERT OR DELETE OR UPDATE ON public.store_rules FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();


--
-- Name: store_variants audit_store_variants; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER audit_store_variants AFTER INSERT OR DELETE OR UPDATE ON public.store_variants FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();


--
-- Name: brand_brain_versions bbv_no_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER bbv_no_update BEFORE DELETE OR UPDATE ON public.brand_brain_versions FOR EACH ROW EXECUTE FUNCTION public.forbid_history_mutation();


--
-- Name: brand_brain_fields brand_brain_fields_catalog_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER brand_brain_fields_catalog_guard BEFORE INSERT OR UPDATE OF section_key, field_key ON public.brand_brain_fields FOR EACH ROW EXECUTE FUNCTION public.guard_brand_brain_field_key();


--
-- Name: brand_brain_proposals brand_brain_proposals_field_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER brand_brain_proposals_field_guard BEFORE INSERT OR UPDATE OF field ON public.brand_brain_proposals FOR EACH ROW EXECUTE FUNCTION public.guard_proposal_field();


--
-- Name: store_variants clear_product_stock_on_variant; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER clear_product_stock_on_variant AFTER INSERT ON public.store_variants FOR EACH ROW EXECUTE FUNCTION public.clear_product_stock_on_variant();


--
-- Name: stock_movements fill_stock_movement_product; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER fill_stock_movement_product BEFORE INSERT ON public.stock_movements FOR EACH ROW EXECUTE FUNCTION public.fill_stock_movement_product();


--
-- Name: memberships guard_membership_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_membership_update BEFORE UPDATE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.guard_membership_update();


--
-- Name: landing_orders guard_order_immutable_columns; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_order_immutable_columns BEFORE UPDATE ON public.landing_orders FOR EACH ROW EXECUTE FUNCTION public.guard_order_immutable_columns();


--
-- Name: landing_order_items guard_order_item_tenant; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_order_item_tenant BEFORE INSERT OR UPDATE ON public.landing_order_items FOR EACH ROW EXECUTE FUNCTION public.guard_order_item_tenant();


--
-- Name: landing_orders guard_order_money_columns; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_order_money_columns BEFORE UPDATE ON public.landing_orders FOR EACH ROW EXECUTE FUNCTION public.guard_order_money_columns();


--
-- Name: landing_orders guard_order_status_transition; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_order_status_transition BEFORE UPDATE OF status ON public.landing_orders FOR EACH ROW EXECUTE FUNCTION public.guard_order_status_transition();


--
-- Name: store_products guard_product_stock; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_product_stock BEFORE INSERT OR UPDATE OF stock ON public.store_products FOR EACH ROW EXECUTE FUNCTION public.guard_product_stock();


--
-- Name: store_returns guard_refund_cap; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_refund_cap BEFORE INSERT OR UPDATE OF status, amount ON public.store_returns FOR EACH ROW EXECUTE FUNCTION public.guard_refund_cap();


--
-- Name: store_returns guard_return_needs_real_order; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_return_needs_real_order BEFORE INSERT OR UPDATE OF status, order_id ON public.store_returns FOR EACH ROW EXECUTE FUNCTION public.guard_return_needs_real_order();


--
-- Name: store_returns guard_return_order_status; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_return_order_status BEFORE INSERT OR UPDATE OF order_id ON public.store_returns FOR EACH ROW EXECUTE FUNCTION public.guard_return_order_status();


--
-- Name: store_variants guard_variant_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_variant_delete BEFORE DELETE ON public.store_variants FOR EACH ROW EXECUTE FUNCTION public.guard_variant_delete();


--
-- Name: workspace_invites guard_workspace_invite_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER guard_workspace_invite_update BEFORE UPDATE ON public.workspace_invites FOR EACH ROW EXECUTE FUNCTION public.guard_workspace_invite_update();


--
-- Name: landing_orders landing_orders_number; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER landing_orders_number BEFORE INSERT ON public.landing_orders FOR EACH ROW EXECUTE FUNCTION public.landing_orders_set_no();


--
-- Name: landing_pages landing_page_options_owner; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER landing_page_options_owner BEFORE UPDATE ON public.landing_pages FOR EACH ROW EXECUTE FUNCTION public.guard_landing_page_options();


--
-- Name: landing_pages landing_pages_slug_sync; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER landing_pages_slug_sync BEFORE INSERT OR UPDATE OF body ON public.landing_pages FOR EACH ROW EXECUTE FUNCTION public.landing_pages_slug_sync();


--
-- Name: landing_pages landing_pages_versioned; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER landing_pages_versioned AFTER INSERT OR UPDATE OF body ON public.landing_pages FOR EACH ROW EXECUTE FUNCTION public.record_landing_page_version();


--
-- Name: memberships memberships_sync_org_member; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER memberships_sync_org_member AFTER INSERT OR UPDATE OF role, deleted_at ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.sync_org_member();


--
-- Name: landing_order_items order_item_stock_apply_trg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER order_item_stock_apply_trg AFTER INSERT ON public.landing_order_items FOR EACH ROW EXECUTE FUNCTION public.order_item_stock_apply();


--
-- Name: landing_orders order_items_stock_reverse_trg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER order_items_stock_reverse_trg AFTER UPDATE OF status ON public.landing_orders FOR EACH ROW EXECUTE FUNCTION public.order_items_stock_reverse();


--
-- Name: landing_orders order_stock_apply_trg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER order_stock_apply_trg AFTER INSERT ON public.landing_orders FOR EACH ROW EXECUTE FUNCTION public.order_stock_apply();


--
-- Name: landing_orders order_stock_reverse_trg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER order_stock_reverse_trg AFTER UPDATE OF status ON public.landing_orders FOR EACH ROW EXECUTE FUNCTION public.order_stock_reverse();


--
-- Name: organizations organizations_default_settings; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER organizations_default_settings AFTER INSERT ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.default_org_settings();


--
-- Name: organizations organizations_default_usage; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER organizations_default_usage AFTER INSERT ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.default_org_usage();


--
-- Name: run_stages run_stages_stale_later; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER run_stages_stale_later AFTER UPDATE ON public.run_stages FOR EACH ROW WHEN (((new.status = 'done'::public.run_stage_status) AND (old.status IS DISTINCT FROM 'done'::public.run_stage_status))) EXECUTE FUNCTION public.stale_later_stages();


--
-- Name: run_stages run_stages_transition_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER run_stages_transition_guard BEFORE UPDATE ON public.run_stages FOR EACH ROW EXECUTE FUNCTION public.guard_run_stage_transition();


--
-- Name: runs runs_transition_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER runs_transition_guard BEFORE UPDATE ON public.runs FOR EACH ROW EXECUTE FUNCTION public.guard_run_transition();


--
-- Name: agent_definitions set_tenant_agent_definitions; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_agent_definitions BEFORE INSERT OR UPDATE ON public.agent_definitions FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: agent_versions set_tenant_agent_versions; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_agent_versions BEFORE INSERT OR UPDATE ON public.agent_versions FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: approvals set_tenant_approvals; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_approvals BEFORE INSERT ON public.approvals FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: brand_brain_conflicts set_tenant_brand_brain_conflicts; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_brand_brain_conflicts BEFORE INSERT ON public.brand_brain_conflicts FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: brand_brain_fields set_tenant_brand_brain_fields; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_brand_brain_fields BEFORE INSERT ON public.brand_brain_fields FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: brand_brain_proposals set_tenant_brand_brain_proposals; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_brand_brain_proposals BEFORE INSERT ON public.brand_brain_proposals FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: clients set_tenant_clients; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_clients BEFORE INSERT ON public.clients FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: project_files set_tenant_project_files; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_project_files BEFORE INSERT ON public.project_files FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: projects set_tenant_projects; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_projects BEFORE INSERT ON public.projects FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: run_stages set_tenant_run_stages; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_run_stages BEFORE INSERT OR UPDATE ON public.run_stages FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: runs set_tenant_runs; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_runs BEFORE INSERT OR UPDATE ON public.runs FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: settings set_tenant_settings; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_settings BEFORE INSERT OR UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: stage_outputs set_tenant_stage_outputs; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER set_tenant_stage_outputs BEFORE INSERT OR UPDATE ON public.stage_outputs FOR EACH ROW EXECUTE FUNCTION public.set_tenant_columns();


--
-- Name: benchmark_cases stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.benchmark_cases FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: ceo_memory stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.ceo_memory FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: copy_drafts stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.copy_drafts FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: coupons stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.coupons FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: experiment_variants stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.experiment_variants FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: experiments stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.experiments FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: jobs stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: landing_pages stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.landing_pages FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: landing_templates stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.landing_templates FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: layer_runs stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.layer_runs FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: order_emails stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.order_emails FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: order_tracking_events stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.order_tracking_events FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: org_members stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.org_members FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: organization_api_keys stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.organization_api_keys FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: playbooks stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.playbooks FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: plugins stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.plugins FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: project_assets stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.project_assets FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: project_plans stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.project_plans FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: prompt_runs stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.prompt_runs FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: schedules stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.schedules FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: stage_output_versions stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.stage_output_versions FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: store_returns stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.store_returns FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: workflows stamp_created_by; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stamp_created_by BEFORE INSERT ON public.workflows FOR EACH ROW EXECUTE FUNCTION public.stamp_created_by();


--
-- Name: store_products stock_adjustment_ledger_trg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stock_adjustment_ledger_trg AFTER UPDATE OF stock ON public.store_products FOR EACH ROW EXECUTE FUNCTION public.stock_adjustment_ledger();


--
-- Name: store_variants stock_adjustment_ledger_trg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stock_adjustment_ledger_trg AFTER UPDATE OF stock ON public.store_variants FOR EACH ROW EXECUTE FUNCTION public.stock_adjustment_ledger();


--
-- Name: store_products stock_opening_ledger_trg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stock_opening_ledger_trg AFTER INSERT ON public.store_products FOR EACH ROW EXECUTE FUNCTION public.stock_opening_ledger();


--
-- Name: store_variants stock_opening_ledger_trg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER stock_opening_ledger_trg AFTER INSERT ON public.store_variants FOR EACH ROW EXECUTE FUNCTION public.stock_opening_ledger();


--
-- Name: store_carts store_carts_guard_trg; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER store_carts_guard_trg BEFORE UPDATE ON public.store_carts FOR EACH ROW EXECUTE FUNCTION public.store_carts_guard();


--
-- Name: store_returns sync_order_refund_state; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER sync_order_refund_state AFTER INSERT OR UPDATE OF status, amount ON public.store_returns FOR EACH ROW EXECUTE FUNCTION public.sync_order_refund_state();


--
-- Name: memberships touch_membership_row; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER touch_membership_row BEFORE UPDATE ON public.memberships FOR EACH ROW EXECUTE FUNCTION public.touch_membership_row();


--
-- Name: workspaces workspaces_seed_agents; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER workspaces_seed_agents AFTER INSERT ON public.workspaces FOR EACH ROW EXECUTE FUNCTION public.seed_agents_on_workspace();


--
-- Name: workspaces workspaces_seed_shipping; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER workspaces_seed_shipping AFTER INSERT ON public.workspaces FOR EACH ROW EXECUTE FUNCTION public.seed_shipping_rates();


--
-- Name: account_closure account_closure_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_closure
    ADD CONSTRAINT account_closure_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: agent_definitions agent_definitions_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_definitions
    ADD CONSTRAINT agent_definitions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: agent_definitions agent_definitions_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_definitions
    ADD CONSTRAINT agent_definitions_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: agent_versions agent_versions_agent_definition_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_versions
    ADD CONSTRAINT agent_versions_agent_definition_id_fkey FOREIGN KEY (agent_definition_id) REFERENCES public.agent_definitions(id) ON DELETE CASCADE;


--
-- Name: agent_versions agent_versions_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_versions
    ADD CONSTRAINT agent_versions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: agent_versions agent_versions_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_versions
    ADD CONSTRAINT agent_versions_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: approvals approvals_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: approvals approvals_decided_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES auth.users(id);


--
-- Name: approvals approvals_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: approvals approvals_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: approvals approvals_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: benchmark_cases benchmark_cases_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benchmark_cases
    ADD CONSTRAINT benchmark_cases_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: benchmark_cases benchmark_cases_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benchmark_cases
    ADD CONSTRAINT benchmark_cases_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: benchmark_cases benchmark_cases_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benchmark_cases
    ADD CONSTRAINT benchmark_cases_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: benchmark_cases benchmark_cases_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benchmark_cases
    ADD CONSTRAINT benchmark_cases_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: benchmark_runs benchmark_runs_case_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benchmark_runs
    ADD CONSTRAINT benchmark_runs_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.benchmark_cases(id) ON DELETE CASCADE;


--
-- Name: benchmark_runs benchmark_runs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benchmark_runs
    ADD CONSTRAINT benchmark_runs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: benchmark_runs benchmark_runs_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benchmark_runs
    ADD CONSTRAINT benchmark_runs_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: blocked_phones blocked_phones_blocked_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocked_phones
    ADD CONSTRAINT blocked_phones_blocked_by_fkey FOREIGN KEY (blocked_by) REFERENCES auth.users(id);


--
-- Name: blocked_phones blocked_phones_source_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocked_phones
    ADD CONSTRAINT blocked_phones_source_order_id_fkey FOREIGN KEY (source_order_id) REFERENCES public.landing_orders(id) ON DELETE SET NULL;


--
-- Name: blocked_phones blocked_phones_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocked_phones
    ADD CONSTRAINT blocked_phones_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: brain_suggestions brain_suggestions_project_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brain_suggestions
    ADD CONSTRAINT brain_suggestions_project_fk FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: brain_suggestions brain_suggestions_run_stage_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brain_suggestions
    ADD CONSTRAINT brain_suggestions_run_stage_fk FOREIGN KEY (run_stage_id) REFERENCES public.run_stages(id) ON DELETE CASCADE;


--
-- Name: brain_suggestions brain_suggestions_workspace_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brain_suggestions
    ADD CONSTRAINT brain_suggestions_workspace_fk FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: brand_brain_conflicts brand_brain_conflicts_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_conflicts
    ADD CONSTRAINT brand_brain_conflicts_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: brand_brain_conflicts brand_brain_conflicts_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_conflicts
    ADD CONSTRAINT brand_brain_conflicts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: brand_brain_conflicts brand_brain_conflicts_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_conflicts
    ADD CONSTRAINT brand_brain_conflicts_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: brand_brain_conflicts brand_brain_conflicts_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_conflicts
    ADD CONSTRAINT brand_brain_conflicts_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: brand_brain_field_defs brand_brain_field_defs_section_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_field_defs
    ADD CONSTRAINT brand_brain_field_defs_section_key_fkey FOREIGN KEY (section_key) REFERENCES public.brand_brain_sections(key) ON DELETE CASCADE;


--
-- Name: brand_brain_fields brand_brain_fields_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_fields
    ADD CONSTRAINT brand_brain_fields_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: brand_brain_fields brand_brain_fields_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_fields
    ADD CONSTRAINT brand_brain_fields_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: brand_brain_fields brand_brain_fields_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_fields
    ADD CONSTRAINT brand_brain_fields_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: brand_brain_fields brand_brain_fields_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_fields
    ADD CONSTRAINT brand_brain_fields_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: brand_brain_proposals brand_brain_proposals_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_proposals
    ADD CONSTRAINT brand_brain_proposals_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: brand_brain_proposals brand_brain_proposals_decided_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_proposals
    ADD CONSTRAINT brand_brain_proposals_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: brand_brain_proposals brand_brain_proposals_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_proposals
    ADD CONSTRAINT brand_brain_proposals_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: brand_brain_proposals brand_brain_proposals_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_proposals
    ADD CONSTRAINT brand_brain_proposals_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: brand_brain_proposals brand_brain_proposals_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_proposals
    ADD CONSTRAINT brand_brain_proposals_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.runs(id) ON DELETE SET NULL;


--
-- Name: brand_brain_proposals brand_brain_proposals_run_stage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_proposals
    ADD CONSTRAINT brand_brain_proposals_run_stage_id_fkey FOREIGN KEY (run_stage_id) REFERENCES public.run_stages(id) ON DELETE SET NULL;


--
-- Name: brand_brain_proposals brand_brain_proposals_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_proposals
    ADD CONSTRAINT brand_brain_proposals_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: brand_brain_versions brand_brain_versions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_versions
    ADD CONSTRAINT brand_brain_versions_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: brand_brain_versions brand_brain_versions_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_versions
    ADD CONSTRAINT brand_brain_versions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: brand_brain_versions brand_brain_versions_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_versions
    ADD CONSTRAINT brand_brain_versions_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: brand_brain_versions brand_brain_versions_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_brain_versions
    ADD CONSTRAINT brand_brain_versions_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: ceo_memory ceo_memory_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ceo_memory
    ADD CONSTRAINT ceo_memory_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: ceo_memory ceo_memory_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ceo_memory
    ADD CONSTRAINT ceo_memory_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: ceo_memory ceo_memory_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ceo_memory
    ADD CONSTRAINT ceo_memory_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: ceo_memory ceo_memory_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ceo_memory
    ADD CONSTRAINT ceo_memory_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: clients clients_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clients
    ADD CONSTRAINT clients_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: clients clients_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clients
    ADD CONSTRAINT clients_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: clients clients_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.clients
    ADD CONSTRAINT clients_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: copy_drafts copy_drafts_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.copy_drafts
    ADD CONSTRAINT copy_drafts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: copy_drafts copy_drafts_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.copy_drafts
    ADD CONSTRAINT copy_drafts_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: copy_drafts copy_drafts_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.copy_drafts
    ADD CONSTRAINT copy_drafts_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: coupon_redemptions coupon_redemptions_coupon_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_coupon_id_fkey FOREIGN KEY (coupon_id) REFERENCES public.coupons(id) ON DELETE CASCADE;


--
-- Name: coupon_redemptions coupon_redemptions_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.landing_orders(id) ON DELETE SET NULL;


--
-- Name: coupon_redemptions coupon_redemptions_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: coupons coupons_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: customer_segments customer_segments_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_segments
    ADD CONSTRAINT customer_segments_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: experiment_variants experiment_variants_experiment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.experiment_variants
    ADD CONSTRAINT experiment_variants_experiment_id_fkey FOREIGN KEY (experiment_id) REFERENCES public.experiments(id) ON DELETE CASCADE;


--
-- Name: experiment_variants experiment_variants_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.experiment_variants
    ADD CONSTRAINT experiment_variants_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: experiment_variants experiment_variants_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.experiment_variants
    ADD CONSTRAINT experiment_variants_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: experiments experiments_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.experiments
    ADD CONSTRAINT experiments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: experiments experiments_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.experiments
    ADD CONSTRAINT experiments_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: experiments experiments_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.experiments
    ADD CONSTRAINT experiments_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: frameworks frameworks_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.frameworks
    ADD CONSTRAINT frameworks_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: frameworks frameworks_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.frameworks
    ADD CONSTRAINT frameworks_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: jobs jobs_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: jobs jobs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: jobs jobs_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: jobs jobs_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.runs(id) ON DELETE SET NULL;


--
-- Name: jobs jobs_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: landing_brief_generations landing_brief_generations_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_brief_generations
    ADD CONSTRAINT landing_brief_generations_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: landing_order_items landing_order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_order_items
    ADD CONSTRAINT landing_order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.landing_orders(id) ON DELETE CASCADE;


--
-- Name: landing_order_items landing_order_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_order_items
    ADD CONSTRAINT landing_order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE SET NULL;


--
-- Name: landing_order_items landing_order_items_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_order_items
    ADD CONSTRAINT landing_order_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.store_variants(id) ON DELETE SET NULL;


--
-- Name: landing_order_items landing_order_items_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_order_items
    ADD CONSTRAINT landing_order_items_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: landing_orders landing_orders_landing_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_orders
    ADD CONSTRAINT landing_orders_landing_id_fkey FOREIGN KEY (landing_id) REFERENCES public.landing_pages(id) ON DELETE SET NULL;


--
-- Name: landing_orders landing_orders_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_orders
    ADD CONSTRAINT landing_orders_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE SET NULL;


--
-- Name: landing_orders landing_orders_spam_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_orders
    ADD CONSTRAINT landing_orders_spam_by_fkey FOREIGN KEY (spam_by) REFERENCES auth.users(id);


--
-- Name: landing_orders landing_orders_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_orders
    ADD CONSTRAINT landing_orders_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.store_variants(id) ON DELETE SET NULL;


--
-- Name: landing_orders landing_orders_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_orders
    ADD CONSTRAINT landing_orders_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: landing_page_versions landing_page_versions_page_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_page_versions
    ADD CONSTRAINT landing_page_versions_page_id_fkey FOREIGN KEY (page_id) REFERENCES public.landing_pages(id) ON DELETE CASCADE;


--
-- Name: landing_page_versions landing_page_versions_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_page_versions
    ADD CONSTRAINT landing_page_versions_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: landing_pages landing_pages_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_pages
    ADD CONSTRAINT landing_pages_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: landing_pages landing_pages_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_pages
    ADD CONSTRAINT landing_pages_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: landing_pages landing_pages_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_pages
    ADD CONSTRAINT landing_pages_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: landing_templates landing_templates_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_templates
    ADD CONSTRAINT landing_templates_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: landing_templates landing_templates_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_templates
    ADD CONSTRAINT landing_templates_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;


--
-- Name: landing_templates landing_templates_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_templates
    ADD CONSTRAINT landing_templates_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: layer_runs layer_runs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.layer_runs
    ADD CONSTRAINT layer_runs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: layer_runs layer_runs_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.layer_runs
    ADD CONSTRAINT layer_runs_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: layer_runs layer_runs_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.layer_runs
    ADD CONSTRAINT layer_runs_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: memberships memberships_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: memberships memberships_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: memberships memberships_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: memberships memberships_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: notification_reads notification_reads_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_reads
    ADD CONSTRAINT notification_reads_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(id) ON DELETE CASCADE;


--
-- Name: notification_reads notification_reads_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_reads
    ADD CONSTRAINT notification_reads_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: notifications notifications_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: notifications notifications_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: notifications notifications_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: order_contacts order_contacts_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_contacts
    ADD CONSTRAINT order_contacts_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.landing_orders(id) ON DELETE CASCADE;


--
-- Name: order_counters order_counters_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_counters
    ADD CONSTRAINT order_counters_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: order_emails order_emails_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_emails
    ADD CONSTRAINT order_emails_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.landing_orders(id) ON DELETE RESTRICT;


--
-- Name: order_emails order_emails_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_emails
    ADD CONSTRAINT order_emails_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: order_ips order_ips_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_ips
    ADD CONSTRAINT order_ips_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.landing_orders(id) ON DELETE CASCADE;


--
-- Name: order_ips order_ips_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_ips
    ADD CONSTRAINT order_ips_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: order_tracking_events order_tracking_events_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_tracking_events
    ADD CONSTRAINT order_tracking_events_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: order_tracking_events order_tracking_events_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_tracking_events
    ADD CONSTRAINT order_tracking_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.landing_orders(id) ON DELETE RESTRICT;


--
-- Name: order_tracking_events order_tracking_events_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_tracking_events
    ADD CONSTRAINT order_tracking_events_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: org_members org_members_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_members
    ADD CONSTRAINT org_members_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: org_members org_members_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_members
    ADD CONSTRAINT org_members_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: org_members org_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_members
    ADD CONSTRAINT org_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: organization_api_keys organization_api_keys_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_api_keys
    ADD CONSTRAINT organization_api_keys_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_flags organization_flags_flag_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_flags
    ADD CONSTRAINT organization_flags_flag_key_fkey FOREIGN KEY (flag_key) REFERENCES public.feature_flags(key) ON DELETE CASCADE;


--
-- Name: organization_flags organization_flags_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_flags
    ADD CONSTRAINT organization_flags_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_settings organization_settings_active_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_settings
    ADD CONSTRAINT organization_settings_active_project_id_fkey FOREIGN KEY (active_project_id) REFERENCES public.projects(id) ON DELETE SET NULL;


--
-- Name: organization_settings organization_settings_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_settings
    ADD CONSTRAINT organization_settings_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_usage organization_usage_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_usage
    ADD CONSTRAINT organization_usage_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organizations organizations_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: organizations organizations_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: peer_reviews peer_reviews_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.peer_reviews
    ADD CONSTRAINT peer_reviews_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: peer_reviews peer_reviews_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.peer_reviews
    ADD CONSTRAINT peer_reviews_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: peer_reviews peer_reviews_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.peer_reviews
    ADD CONSTRAINT peer_reviews_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.runs(id) ON DELETE CASCADE;


--
-- Name: peer_reviews peer_reviews_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.peer_reviews
    ADD CONSTRAINT peer_reviews_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: playbooks playbooks_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.playbooks
    ADD CONSTRAINT playbooks_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: playbooks playbooks_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.playbooks
    ADD CONSTRAINT playbooks_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: playbooks playbooks_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.playbooks
    ADD CONSTRAINT playbooks_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: playbooks playbooks_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.playbooks
    ADD CONSTRAINT playbooks_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: plugin_runs plugin_runs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plugin_runs
    ADD CONSTRAINT plugin_runs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: plugin_runs plugin_runs_plugin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plugin_runs
    ADD CONSTRAINT plugin_runs_plugin_id_fkey FOREIGN KEY (plugin_id) REFERENCES public.plugins(id) ON DELETE CASCADE;


--
-- Name: plugin_runs plugin_runs_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plugin_runs
    ADD CONSTRAINT plugin_runs_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.runs(id) ON DELETE SET NULL;


--
-- Name: plugin_runs plugin_runs_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plugin_runs
    ADD CONSTRAINT plugin_runs_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: plugins plugins_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plugins
    ADD CONSTRAINT plugins_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: plugins plugins_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.plugins
    ADD CONSTRAINT plugins_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: product_costs product_costs_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_costs
    ADD CONSTRAINT product_costs_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE CASCADE;


--
-- Name: product_costs product_costs_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_costs
    ADD CONSTRAINT product_costs_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.store_variants(id) ON DELETE CASCADE;


--
-- Name: product_costs product_costs_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_costs
    ADD CONSTRAINT product_costs_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: project_assets project_assets_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_assets
    ADD CONSTRAINT project_assets_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: project_assets project_assets_parent_asset_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_assets
    ADD CONSTRAINT project_assets_parent_asset_id_fkey FOREIGN KEY (parent_asset_id) REFERENCES public.project_assets(id) ON DELETE SET NULL;


--
-- Name: project_assets project_assets_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_assets
    ADD CONSTRAINT project_assets_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: project_assets project_assets_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_assets
    ADD CONSTRAINT project_assets_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: project_files project_files_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_files
    ADD CONSTRAINT project_files_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: project_files project_files_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_files
    ADD CONSTRAINT project_files_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: project_files project_files_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_files
    ADD CONSTRAINT project_files_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: project_files project_files_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_files
    ADD CONSTRAINT project_files_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: project_plans project_plans_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_plans
    ADD CONSTRAINT project_plans_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: project_plans project_plans_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_plans
    ADD CONSTRAINT project_plans_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: project_plans project_plans_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_plans
    ADD CONSTRAINT project_plans_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: projects projects_client_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE RESTRICT;


--
-- Name: projects projects_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: projects projects_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: projects projects_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: prompt_registry prompt_registry_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompt_registry
    ADD CONSTRAINT prompt_registry_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: prompt_registry prompt_registry_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompt_registry
    ADD CONSTRAINT prompt_registry_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: prompt_runs prompt_runs_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompt_runs
    ADD CONSTRAINT prompt_runs_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: prompt_runs prompt_runs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompt_runs
    ADD CONSTRAINT prompt_runs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: prompt_runs prompt_runs_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompt_runs
    ADD CONSTRAINT prompt_runs_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: prompt_runs prompt_runs_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prompt_runs
    ADD CONSTRAINT prompt_runs_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: purchase_order_items purchase_order_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE CASCADE;


--
-- Name: purchase_order_items purchase_order_items_purchase_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES public.purchase_orders(id) ON DELETE CASCADE;


--
-- Name: purchase_order_items purchase_order_items_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.store_variants(id) ON DELETE SET NULL;


--
-- Name: purchase_orders purchase_orders_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: push_subscriptions push_subscriptions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: push_subscriptions push_subscriptions_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_permission_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_permission_key_fkey FOREIGN KEY (permission_key) REFERENCES public.permissions(key) ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_role_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_role_key_fkey FOREIGN KEY (role_key) REFERENCES public.roles(key) ON DELETE CASCADE;


--
-- Name: run_stages run_stages_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.run_stages
    ADD CONSTRAINT run_stages_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: run_stages run_stages_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.run_stages
    ADD CONSTRAINT run_stages_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.runs(id) ON DELETE CASCADE;


--
-- Name: run_stages run_stages_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.run_stages
    ADD CONSTRAINT run_stages_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: runs runs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.runs
    ADD CONSTRAINT runs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: runs runs_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.runs
    ADD CONSTRAINT runs_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: runs runs_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.runs
    ADD CONSTRAINT runs_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: schedules schedules_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: schedules schedules_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: schedules schedules_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: schedules schedules_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: settings settings_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: settings settings_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: settings settings_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: shipping_rates shipping_rates_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_rates
    ADD CONSTRAINT shipping_rates_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: stage_calls stage_calls_agent_version_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_calls
    ADD CONSTRAINT stage_calls_agent_version_id_fkey FOREIGN KEY (agent_version_id) REFERENCES public.agent_versions(id) ON DELETE SET NULL;


--
-- Name: stage_calls stage_calls_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_calls
    ADD CONSTRAINT stage_calls_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: stage_calls stage_calls_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_calls
    ADD CONSTRAINT stage_calls_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.runs(id) ON DELETE CASCADE;


--
-- Name: stage_calls stage_calls_run_stage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_calls
    ADD CONSTRAINT stage_calls_run_stage_id_fkey FOREIGN KEY (run_stage_id) REFERENCES public.run_stages(id) ON DELETE CASCADE;


--
-- Name: stage_calls stage_calls_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_calls
    ADD CONSTRAINT stage_calls_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: stage_output_versions stage_output_versions_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_output_versions
    ADD CONSTRAINT stage_output_versions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: stage_output_versions stage_output_versions_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_output_versions
    ADD CONSTRAINT stage_output_versions_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: stage_output_versions stage_output_versions_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_output_versions
    ADD CONSTRAINT stage_output_versions_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.runs(id) ON DELETE CASCADE;


--
-- Name: stage_output_versions stage_output_versions_run_stage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_output_versions
    ADD CONSTRAINT stage_output_versions_run_stage_id_fkey FOREIGN KEY (run_stage_id) REFERENCES public.run_stages(id) ON DELETE SET NULL;


--
-- Name: stage_output_versions stage_output_versions_source_version_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_output_versions
    ADD CONSTRAINT stage_output_versions_source_version_id_fkey FOREIGN KEY (source_version_id) REFERENCES public.stage_output_versions(id) ON DELETE SET NULL;


--
-- Name: stage_output_versions stage_output_versions_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_output_versions
    ADD CONSTRAINT stage_output_versions_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: stage_outputs stage_outputs_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_outputs
    ADD CONSTRAINT stage_outputs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: stage_outputs stage_outputs_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_outputs
    ADD CONSTRAINT stage_outputs_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: stage_outputs stage_outputs_run_stage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_outputs
    ADD CONSTRAINT stage_outputs_run_stage_id_fkey FOREIGN KEY (run_stage_id) REFERENCES public.run_stages(id) ON DELETE CASCADE;


--
-- Name: stage_outputs stage_outputs_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stage_outputs
    ADD CONSTRAINT stage_outputs_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: stock_movements stock_movements_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE CASCADE;


--
-- Name: stock_movements stock_movements_ref_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_ref_order_id_fkey FOREIGN KEY (ref_order_id) REFERENCES public.landing_orders(id) ON DELETE SET NULL;


--
-- Name: stock_movements stock_movements_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.store_variants(id) ON DELETE CASCADE;


--
-- Name: stock_movements stock_movements_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_carts store_carts_recovered_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_carts
    ADD CONSTRAINT store_carts_recovered_order_id_fkey FOREIGN KEY (recovered_order_id) REFERENCES public.landing_orders(id) ON DELETE SET NULL;


--
-- Name: store_carts store_carts_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_carts
    ADD CONSTRAINT store_carts_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.landing_pages(id) ON DELETE CASCADE;


--
-- Name: store_carts store_carts_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_carts
    ADD CONSTRAINT store_carts_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_domains store_domains_store_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_domains
    ADD CONSTRAINT store_domains_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.landing_pages(id) ON DELETE CASCADE;


--
-- Name: store_domains store_domains_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_domains
    ADD CONSTRAINT store_domains_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_posts store_posts_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_posts
    ADD CONSTRAINT store_posts_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_products store_products_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_products
    ADD CONSTRAINT store_products_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_return_items store_return_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_return_items
    ADD CONSTRAINT store_return_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE SET NULL;


--
-- Name: store_return_items store_return_items_return_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_return_items
    ADD CONSTRAINT store_return_items_return_id_fkey FOREIGN KEY (return_id) REFERENCES public.store_returns(id) ON DELETE CASCADE;


--
-- Name: store_return_items store_return_items_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_return_items
    ADD CONSTRAINT store_return_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.store_variants(id) ON DELETE SET NULL;


--
-- Name: store_returns store_returns_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_returns
    ADD CONSTRAINT store_returns_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.landing_orders(id) ON DELETE RESTRICT;


--
-- Name: store_returns store_returns_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_returns
    ADD CONSTRAINT store_returns_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_reviews store_reviews_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_reviews
    ADD CONSTRAINT store_reviews_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.landing_orders(id) ON DELETE RESTRICT;


--
-- Name: store_reviews store_reviews_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_reviews
    ADD CONSTRAINT store_reviews_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE CASCADE;


--
-- Name: store_reviews store_reviews_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_reviews
    ADD CONSTRAINT store_reviews_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_rules store_rules_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_rules
    ADD CONSTRAINT store_rules_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_shipping_rules store_shipping_rules_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_shipping_rules
    ADD CONSTRAINT store_shipping_rules_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_upsells store_upsells_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_upsells
    ADD CONSTRAINT store_upsells_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE CASCADE;


--
-- Name: store_upsells store_upsells_upsell_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_upsells
    ADD CONSTRAINT store_upsells_upsell_id_fkey FOREIGN KEY (upsell_id) REFERENCES public.store_products(id) ON DELETE CASCADE;


--
-- Name: store_upsells store_upsells_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_upsells
    ADD CONSTRAINT store_upsells_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: store_variants store_variants_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_variants
    ADD CONSTRAINT store_variants_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.store_products(id) ON DELETE CASCADE;


--
-- Name: store_variants store_variants_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_variants
    ADD CONSTRAINT store_variants_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: telegram_bindings telegram_bindings_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.telegram_bindings
    ADD CONSTRAINT telegram_bindings_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: workflows workflows_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflows
    ADD CONSTRAINT workflows_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: workflows workflows_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflows
    ADD CONSTRAINT workflows_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: workflows workflows_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflows
    ADD CONSTRAINT workflows_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: workspace_invites workspace_invites_accepted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_invites
    ADD CONSTRAINT workspace_invites_accepted_by_fkey FOREIGN KEY (accepted_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: workspace_invites workspace_invites_invited_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_invites
    ADD CONSTRAINT workspace_invites_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: workspace_invites workspace_invites_workspace_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspace_invites
    ADD CONSTRAINT workspace_invites_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE CASCADE;


--
-- Name: workspaces workspaces_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: workspaces workspaces_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: workspaces workspaces_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workspaces
    ADD CONSTRAINT workspaces_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: account_closure; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.account_closure ENABLE ROW LEVEL SECURITY;

--
-- Name: account_closure account_closure_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY account_closure_own ON public.account_closure FOR SELECT USING ((user_id = auth.uid()));


--
-- Name: agent_definitions ad_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ad_all ON public.agent_definitions USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: agent_catalog; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.agent_catalog ENABLE ROW LEVEL SECURITY;

--
-- Name: agent_definitions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.agent_definitions ENABLE ROW LEVEL SECURITY;

--
-- Name: agent_seed_failures; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.agent_seed_failures ENABLE ROW LEVEL SECURITY;

--
-- Name: agent_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.agent_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: approvals ap_decide; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ap_decide ON public.approvals FOR UPDATE USING (public.is_workspace_editor(workspace_id));


--
-- Name: approvals ap_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ap_select ON public.approvals FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: approvals ap_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ap_write ON public.approvals FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: approvals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.approvals ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_log audit_insert_member; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY audit_insert_member ON public.audit_log FOR INSERT TO service_role WITH CHECK (public.is_workspace_member(workspace_id));


--
-- Name: audit_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_log audit_read_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY audit_read_admin ON public.audit_log FOR SELECT TO authenticated USING ((public.is_workspace_owner(workspace_id) OR public.is_platform_admin()));


--
-- Name: agent_versions av_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY av_all ON public.agent_versions USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: brand_brain_field_defs bb_defs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY bb_defs_read ON public.brand_brain_field_defs FOR SELECT TO authenticated USING (true);


--
-- Name: brand_brain_sections bb_sections_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY bb_sections_read ON public.brand_brain_sections FOR SELECT TO authenticated USING (true);


--
-- Name: brand_brain_conflicts bbc_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY bbc_all ON public.brand_brain_conflicts USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: brand_brain_fields bbf_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY bbf_select ON public.brand_brain_fields FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: brand_brain_proposals bbp_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY bbp_insert ON public.brand_brain_proposals FOR INSERT TO authenticated WITH CHECK ((public.is_workspace_editor(workspace_id) AND (status = 'pending'::public.approval_status) AND (decided_by IS NULL) AND (decided_at IS NULL)));


--
-- Name: brand_brain_proposals bbp_owner_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY bbp_owner_delete ON public.brand_brain_proposals FOR DELETE USING (public.is_workspace_owner(workspace_id));


--
-- Name: brand_brain_proposals bbp_owner_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY bbp_owner_update ON public.brand_brain_proposals FOR UPDATE USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));


--
-- Name: brand_brain_proposals bbp_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY bbp_read ON public.brand_brain_proposals FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: brand_brain_versions bbv_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY bbv_select ON public.brand_brain_versions FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: benchmark_cases; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.benchmark_cases ENABLE ROW LEVEL SECURITY;

--
-- Name: benchmark_cases benchmark_cases_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY benchmark_cases_select ON public.benchmark_cases FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: benchmark_cases benchmark_cases_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY benchmark_cases_write ON public.benchmark_cases FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: benchmark_runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.benchmark_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: benchmark_runs benchmark_runs_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY benchmark_runs_select ON public.benchmark_runs FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: benchmark_runs benchmark_runs_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY benchmark_runs_write ON public.benchmark_runs FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: blocked_phones; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.blocked_phones ENABLE ROW LEVEL SECURITY;

--
-- Name: blocked_phones blocked_phones_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY blocked_phones_delete ON public.blocked_phones FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: blocked_phones blocked_phones_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY blocked_phones_insert ON public.blocked_phones FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: blocked_phones blocked_phones_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY blocked_phones_read ON public.blocked_phones FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = blocked_phones.workspace_id) AND (m.user_id = auth.uid()) AND (m.deleted_at IS NULL)))));


--
-- Name: blocked_phones blocked_phones_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY blocked_phones_update ON public.blocked_phones FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: brain_suggestions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.brain_suggestions ENABLE ROW LEVEL SECURITY;

--
-- Name: brain_suggestions brain_suggestions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY brain_suggestions_read ON public.brain_suggestions FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: brain_suggestions brain_suggestions_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY brain_suggestions_write ON public.brain_suggestions TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: brand_brain_conflicts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.brand_brain_conflicts ENABLE ROW LEVEL SECURITY;

--
-- Name: brand_brain_field_defs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.brand_brain_field_defs ENABLE ROW LEVEL SECURITY;

--
-- Name: brand_brain_fields; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.brand_brain_fields ENABLE ROW LEVEL SECURITY;

--
-- Name: brand_brain_proposals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.brand_brain_proposals ENABLE ROW LEVEL SECURITY;

--
-- Name: brand_brain_sections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.brand_brain_sections ENABLE ROW LEVEL SECURITY;

--
-- Name: brand_brain_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.brand_brain_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: ceo_memory; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ceo_memory ENABLE ROW LEVEL SECURITY;

--
-- Name: ceo_memory ceo_memory_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ceo_memory_select ON public.ceo_memory FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: ceo_memory ceo_memory_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ceo_memory_update ON public.ceo_memory FOR UPDATE USING (public.is_workspace_editor(workspace_id));


--
-- Name: ceo_memory ceo_memory_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ceo_memory_write ON public.ceo_memory FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: chain_runs_archive; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.chain_runs_archive ENABLE ROW LEVEL SECURITY;

--
-- Name: clients cl_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cl_all ON public.clients USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: clients; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

--
-- Name: copy_drafts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.copy_drafts ENABLE ROW LEVEL SECURITY;

--
-- Name: copy_drafts copy_drafts_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY copy_drafts_delete ON public.copy_drafts FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: copy_drafts copy_drafts_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY copy_drafts_insert ON public.copy_drafts FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: copy_drafts copy_drafts_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY copy_drafts_read ON public.copy_drafts FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: copy_drafts copy_drafts_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY copy_drafts_update ON public.copy_drafts FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: coupon_redemptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

--
-- Name: coupon_redemptions coupon_redemptions_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY coupon_redemptions_insert ON public.coupon_redemptions FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: coupon_redemptions coupon_redemptions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY coupon_redemptions_read ON public.coupon_redemptions FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: coupons; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

--
-- Name: coupons coupons_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY coupons_delete ON public.coupons FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: coupons coupons_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY coupons_insert ON public.coupons FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: coupons coupons_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY coupons_read ON public.coupons FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: coupons coupons_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY coupons_update ON public.coupons FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: customer_segments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_segments ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_segments customer_segments_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_segments_delete ON public.customer_segments FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: customer_segments customer_segments_editor_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_segments_editor_read ON public.customer_segments FOR SELECT TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: customer_segments customer_segments_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_segments_insert ON public.customer_segments FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: customer_segments customer_segments_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_segments_update ON public.customer_segments FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: experiment_variants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.experiment_variants ENABLE ROW LEVEL SECURITY;

--
-- Name: experiment_variants experiment_variants_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY experiment_variants_delete ON public.experiment_variants FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: experiment_variants experiment_variants_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY experiment_variants_insert ON public.experiment_variants FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: experiment_variants experiment_variants_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY experiment_variants_read ON public.experiment_variants FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: experiment_variants experiment_variants_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY experiment_variants_update ON public.experiment_variants FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: experiments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.experiments ENABLE ROW LEVEL SECURITY;

--
-- Name: experiments experiments_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY experiments_delete ON public.experiments FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: experiments experiments_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY experiments_insert ON public.experiments FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: experiments experiments_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY experiments_read ON public.experiments FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: experiments experiments_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY experiments_update ON public.experiments FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: feature_flags; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

--
-- Name: feature_flags flags_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY flags_read ON public.feature_flags FOR SELECT TO authenticated USING (true);


--
-- Name: frameworks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.frameworks ENABLE ROW LEVEL SECURITY;

--
-- Name: frameworks frameworks_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY frameworks_read ON public.frameworks FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: hook_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.hook_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: hook_templates hook_templates_admin_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY hook_templates_admin_write ON public.hook_templates TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());


--
-- Name: hook_templates hook_templates_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY hook_templates_read ON public.hook_templates FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.user_id = auth.uid()) AND (m.deleted_at IS NULL)))));


--
-- Name: jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: jobs jobs_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY jobs_select ON public.jobs FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: jobs jobs_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY jobs_update ON public.jobs FOR UPDATE USING (public.is_workspace_editor(workspace_id));


--
-- Name: jobs jobs_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY jobs_write ON public.jobs FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: landing_brief_generations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.landing_brief_generations ENABLE ROW LEVEL SECURITY;

--
-- Name: landing_brief_generations landing_brief_generations_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_brief_generations_delete ON public.landing_brief_generations FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: landing_brief_generations landing_brief_generations_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_brief_generations_insert ON public.landing_brief_generations FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: landing_brief_generations landing_brief_generations_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_brief_generations_read ON public.landing_brief_generations FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: landing_brief_generations landing_brief_generations_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_brief_generations_update ON public.landing_brief_generations FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: landing_order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.landing_order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: landing_order_items landing_order_items_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_order_items_read ON public.landing_order_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.user_id = auth.uid()) AND (m.deleted_at IS NULL) AND (m.workspace_id = landing_order_items.workspace_id)))));


--
-- Name: landing_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.landing_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: landing_orders landing_orders_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_orders_delete ON public.landing_orders FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: landing_orders landing_orders_member_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_orders_member_insert ON public.landing_orders FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: landing_orders landing_orders_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_orders_read ON public.landing_orders FOR SELECT TO authenticated USING (((workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = landing_orders.workspace_id) AND (m.user_id = auth.uid()) AND (m.deleted_at IS NULL))))));


--
-- Name: landing_orders_scope_audit; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.landing_orders_scope_audit ENABLE ROW LEVEL SECURITY;

--
-- Name: landing_orders landing_orders_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_orders_update ON public.landing_orders FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));


--
-- Name: landing_page_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.landing_page_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: landing_page_versions landing_page_versions_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_page_versions_read ON public.landing_page_versions FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: landing_pages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.landing_pages ENABLE ROW LEVEL SECURITY;

--
-- Name: landing_pages landing_pages_member_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_pages_member_delete ON public.landing_pages FOR DELETE TO authenticated USING (((workspace_id IS NOT NULL) AND public.is_workspace_editor(workspace_id)));


--
-- Name: landing_pages landing_pages_member_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_pages_member_insert ON public.landing_pages FOR INSERT TO authenticated WITH CHECK (((workspace_id IS NOT NULL) AND public.is_workspace_editor(workspace_id)));


--
-- Name: landing_pages landing_pages_member_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_pages_member_read ON public.landing_pages FOR SELECT TO authenticated USING (((workspace_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = landing_pages.workspace_id) AND (m.user_id = auth.uid()) AND (m.deleted_at IS NULL))))));


--
-- Name: landing_pages landing_pages_member_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_pages_member_update ON public.landing_pages FOR UPDATE TO authenticated USING (((workspace_id IS NOT NULL) AND public.is_workspace_editor(workspace_id))) WITH CHECK (((workspace_id IS NOT NULL) AND public.is_workspace_editor(workspace_id)));


--
-- Name: landing_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.landing_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: landing_templates landing_templates_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_templates_delete ON public.landing_templates FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: landing_templates landing_templates_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_templates_read ON public.landing_templates FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: landing_templates landing_templates_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY landing_templates_write ON public.landing_templates FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: layer_runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.layer_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: layer_runs layer_runs_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY layer_runs_delete ON public.layer_runs FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: layer_runs layer_runs_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY layer_runs_insert ON public.layer_runs FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: layer_runs layer_runs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY layer_runs_read ON public.layer_runs FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: layer_runs layer_runs_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY layer_runs_update ON public.layer_runs FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: memberships mem_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY mem_select ON public.memberships FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: memberships mem_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY mem_update ON public.memberships FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));


--
-- Name: memberships; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

--
-- Name: notification_reads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;

--
-- Name: notification_reads notification_reads_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY notification_reads_own ON public.notification_reads TO authenticated USING ((user_id = auth.uid())) WITH CHECK (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM (public.notifications n
     JOIN public.memberships m ON ((m.workspace_id = n.workspace_id)))
  WHERE ((n.id = notification_reads.notification_id) AND (m.user_id = auth.uid()) AND (m.deleted_at IS NULL))))));


--
-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: notifications notifications_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY notifications_select ON public.notifications FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: notifications notifications_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY notifications_update ON public.notifications FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: notifications notifications_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY notifications_write ON public.notifications FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: order_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: order_contacts order_contacts_editor_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY order_contacts_editor_all ON public.order_contacts TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: order_counters; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_counters ENABLE ROW LEVEL SECURITY;

--
-- Name: order_emails; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_emails ENABLE ROW LEVEL SECURITY;

--
-- Name: order_emails order_emails_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY order_emails_insert ON public.order_emails FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: order_emails order_emails_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY order_emails_read ON public.order_emails FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: order_ips; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_ips ENABLE ROW LEVEL SECURITY;

--
-- Name: order_ips order_ips_editor_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY order_ips_editor_all ON public.order_ips TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: order_limit_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_limit_events ENABLE ROW LEVEL SECURITY;

--
-- Name: order_limit_events order_limit_events_member_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY order_limit_events_member_read ON public.order_limit_events FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: order_tracking_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.order_tracking_events ENABLE ROW LEVEL SECURITY;

--
-- Name: order_tracking_events order_tracking_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY order_tracking_read ON public.order_tracking_events FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = order_tracking_events.workspace_id) AND (m.user_id = auth.uid()) AND (m.deleted_at IS NULL)))));


--
-- Name: order_tracking_events order_tracking_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY order_tracking_write ON public.order_tracking_events FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: organization_flags org_flags_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_flags_read ON public.organization_flags FOR SELECT USING (public.is_org_member(organization_id));


--
-- Name: organization_flags org_flags_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_flags_write ON public.organization_flags TO authenticated USING (public.has_permission(organization_id, 'org.manage'::text)) WITH CHECK (public.has_permission(organization_id, 'org.manage'::text));


--
-- Name: org_members; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;

--
-- Name: org_members org_members_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_members_select ON public.org_members FOR SELECT USING (public.is_org_member(organization_id));


--
-- Name: org_members org_members_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_members_write ON public.org_members FOR INSERT TO authenticated WITH CHECK (public.has_permission(organization_id, 'users.manage'::text));


--
-- Name: organizations org_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_select ON public.organizations FOR SELECT USING (public.is_org_member(id));


--
-- Name: organizations org_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_update ON public.organizations FOR UPDATE TO authenticated USING (public.has_permission(id, 'org.manage'::text));


--
-- Name: organization_usage org_usage_owner; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_usage_owner ON public.organization_usage USING (public.has_permission(organization_id, 'org.manage'::text)) WITH CHECK (public.has_permission(organization_id, 'org.manage'::text));


--
-- Name: organization_api_keys; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_api_keys ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_api_keys organization_api_keys_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY organization_api_keys_read ON public.organization_api_keys FOR SELECT USING (public.has_permission(organization_id, 'org.manage'::text));


--
-- Name: organization_api_keys organization_api_keys_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY organization_api_keys_write ON public.organization_api_keys TO authenticated USING (public.has_permission(organization_id, 'org.manage'::text)) WITH CHECK (public.has_permission(organization_id, 'org.manage'::text));


--
-- Name: organization_flags; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_flags ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_settings organization_settings_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY organization_settings_read ON public.organization_settings FOR SELECT TO authenticated USING (public.is_org_member(organization_id));


--
-- Name: organization_settings organization_settings_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY organization_settings_write ON public.organization_settings TO authenticated USING (public.has_permission(organization_id, 'org.manage'::text)) WITH CHECK (public.has_permission(organization_id, 'org.manage'::text));


--
-- Name: organization_usage; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_usage ENABLE ROW LEVEL SECURITY;

--
-- Name: organizations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

--
-- Name: peer_reviews; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.peer_reviews ENABLE ROW LEVEL SECURITY;

--
-- Name: peer_reviews peer_reviews_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY peer_reviews_read ON public.peer_reviews FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: peer_reviews peer_reviews_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY peer_reviews_write ON public.peer_reviews FOR INSERT TO authenticated WITH CHECK (public.is_workspace_member(workspace_id));


--
-- Name: permissions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;

--
-- Name: permissions perms_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY perms_read ON public.permissions FOR SELECT TO authenticated USING (true);


--
-- Name: project_files pf_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY pf_all ON public.project_files USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: playbooks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.playbooks ENABLE ROW LEVEL SECURITY;

--
-- Name: playbooks playbooks_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY playbooks_select ON public.playbooks FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: playbooks playbooks_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY playbooks_update ON public.playbooks FOR UPDATE USING (public.is_workspace_editor(workspace_id));


--
-- Name: playbooks playbooks_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY playbooks_write ON public.playbooks FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: plugin_runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plugin_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: plugin_runs plugin_runs_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY plugin_runs_delete ON public.plugin_runs FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: plugin_runs plugin_runs_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY plugin_runs_insert ON public.plugin_runs FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: plugin_runs plugin_runs_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY plugin_runs_read ON public.plugin_runs FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: plugin_runs plugin_runs_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY plugin_runs_update ON public.plugin_runs FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: plugins; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.plugins ENABLE ROW LEVEL SECURITY;

--
-- Name: plugins plugins_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY plugins_delete ON public.plugins FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: plugins plugins_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY plugins_insert ON public.plugins FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: plugins plugins_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY plugins_read ON public.plugins FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: plugins plugins_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY plugins_update ON public.plugins FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: projects pr_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY pr_all ON public.projects USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: product_costs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_costs ENABLE ROW LEVEL SECURITY;

--
-- Name: product_costs product_costs_editor_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_costs_editor_all ON public.product_costs TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: project_assets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.project_assets ENABLE ROW LEVEL SECURITY;

--
-- Name: project_assets project_assets_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_assets_read ON public.project_assets FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: project_assets project_assets_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_assets_update ON public.project_assets FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: project_assets project_assets_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_assets_write ON public.project_assets FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: project_files; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.project_files ENABLE ROW LEVEL SECURITY;

--
-- Name: project_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.project_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: project_plans project_plans_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_plans_delete ON public.project_plans FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: project_plans project_plans_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_plans_read ON public.project_plans FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: project_plans project_plans_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_plans_update ON public.project_plans FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: project_plans project_plans_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_plans_write ON public.project_plans FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: projects; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

--
-- Name: prompt_registry; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prompt_registry ENABLE ROW LEVEL SECURITY;

--
-- Name: prompt_registry prompt_registry_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY prompt_registry_read ON public.prompt_registry FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: prompt_runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prompt_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: prompt_runs prompt_runs_editor_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY prompt_runs_editor_select ON public.prompt_runs FOR SELECT TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: prompt_runs prompt_runs_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY prompt_runs_write ON public.prompt_runs FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: purchase_order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_order_items purchase_order_items_editor_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY purchase_order_items_editor_read ON public.purchase_order_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.purchase_orders po
  WHERE ((po.id = purchase_order_items.purchase_order_id) AND public.is_workspace_editor(po.workspace_id)))));


--
-- Name: purchase_order_items purchase_order_items_editor_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY purchase_order_items_editor_write ON public.purchase_order_items TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.purchase_orders po
  WHERE ((po.id = purchase_order_items.purchase_order_id) AND public.is_workspace_editor(po.workspace_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.purchase_orders po
  WHERE ((po.id = purchase_order_items.purchase_order_id) AND public.is_workspace_editor(po.workspace_id)))));


--
-- Name: purchase_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_orders purchase_orders_editor_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY purchase_orders_editor_read ON public.purchase_orders FOR SELECT TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: purchase_orders purchase_orders_editor_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY purchase_orders_editor_write ON public.purchase_orders TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: push_subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: push_subscriptions push_subscriptions_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY push_subscriptions_delete ON public.push_subscriptions FOR DELETE USING ((user_id = auth.uid()));


--
-- Name: push_subscriptions push_subscriptions_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY push_subscriptions_insert ON public.push_subscriptions FOR INSERT TO authenticated WITH CHECK (((user_id = auth.uid()) AND public.is_workspace_member(workspace_id)));


--
-- Name: push_subscriptions push_subscriptions_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY push_subscriptions_select ON public.push_subscriptions FOR SELECT USING ((user_id = auth.uid()));


--
-- Name: push_subscriptions push_subscriptions_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY push_subscriptions_update ON public.push_subscriptions FOR UPDATE USING ((user_id = auth.uid()));


--
-- Name: role_permissions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

--
-- Name: role_permissions role_perms_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY role_perms_read ON public.role_permissions FOR SELECT TO authenticated USING (true);


--
-- Name: roles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

--
-- Name: roles roles_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY roles_read ON public.roles FOR SELECT TO authenticated USING (true);


--
-- Name: run_stages rs_editor_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY rs_editor_all ON public.run_stages TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: run_stages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.run_stages ENABLE ROW LEVEL SECURITY;

--
-- Name: runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.runs ENABLE ROW LEVEL SECURITY;

--
-- Name: runs runs_editor_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY runs_editor_all ON public.runs TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: stage_calls sc_editor_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sc_editor_read ON public.stage_calls FOR SELECT TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: stage_calls sc_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sc_insert ON public.stage_calls FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: schedules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;

--
-- Name: schedules schedules_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY schedules_delete ON public.schedules FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: schedules schedules_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY schedules_select ON public.schedules FOR SELECT USING (public.is_workspace_member(workspace_id));


--
-- Name: schedules schedules_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY schedules_update ON public.schedules FOR UPDATE USING (public.is_workspace_editor(workspace_id));


--
-- Name: schedules schedules_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY schedules_write ON public.schedules FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: settings set_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY set_read ON public.settings FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: settings set_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY set_write ON public.settings TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));


--
-- Name: settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

--
-- Name: shipping_rates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shipping_rates ENABLE ROW LEVEL SECURITY;

--
-- Name: shipping_rates shipping_rates_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shipping_rates_read ON public.shipping_rates FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = shipping_rates.workspace_id) AND (m.user_id = auth.uid()) AND (m.deleted_at IS NULL)))));


--
-- Name: shipping_rates shipping_rates_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shipping_rates_write ON public.shipping_rates TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));


--
-- Name: stage_outputs so_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY so_all ON public.stage_outputs USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: stage_output_versions sov_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sov_all ON public.stage_output_versions USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: stage_calls; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stage_calls ENABLE ROW LEVEL SECURITY;

--
-- Name: stage_output_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stage_output_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: stage_outputs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stage_outputs ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_movements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_movements stock_movements_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY stock_movements_read ON public.stock_movements FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: store_carts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_carts ENABLE ROW LEVEL SECURITY;

--
-- Name: store_carts store_carts_editor_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_carts_editor_read ON public.store_carts FOR SELECT TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: store_carts store_carts_member_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_carts_member_write ON public.store_carts FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_carts store_carts_shopper_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_carts_shopper_insert ON public.store_carts FOR INSERT TO authenticated, anon WITH CHECK (((workspace_id IS NOT NULL) AND (store_id IS NOT NULL) AND (recovered_order_id IS NULL) AND public.workspace_has_storefront(workspace_id) AND public.landing_page_belongs(store_id, workspace_id)));


--
-- Name: store_domains; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_domains ENABLE ROW LEVEL SECURITY;

--
-- Name: store_domains store_domains_member; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_domains_member ON public.store_domains TO authenticated USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_posts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_posts ENABLE ROW LEVEL SECURITY;

--
-- Name: store_posts store_posts_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_posts_delete ON public.store_posts FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: store_posts store_posts_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_posts_insert ON public.store_posts FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_posts store_posts_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_posts_read ON public.store_posts FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: store_posts store_posts_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_posts_update ON public.store_posts FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_products ENABLE ROW LEVEL SECURITY;

--
-- Name: store_products store_products_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_products_insert ON public.store_products FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_products store_products_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_products_read ON public.store_products FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: store_products store_products_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_products_update ON public.store_products FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_return_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_return_items ENABLE ROW LEVEL SECURITY;

--
-- Name: store_return_items store_return_items_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_return_items_read ON public.store_return_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.store_returns r
  WHERE ((r.id = store_return_items.return_id) AND public.is_workspace_member(r.workspace_id)))));


--
-- Name: store_return_items store_return_items_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_return_items_write ON public.store_return_items TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.store_returns r
  WHERE ((r.id = store_return_items.return_id) AND public.is_workspace_editor(r.workspace_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.store_returns r
  WHERE ((r.id = store_return_items.return_id) AND public.is_workspace_editor(r.workspace_id)))));


--
-- Name: store_returns; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_returns ENABLE ROW LEVEL SECURITY;

--
-- Name: store_returns store_returns_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_returns_delete ON public.store_returns FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: store_returns store_returns_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_returns_insert ON public.store_returns FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_returns store_returns_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_returns_read ON public.store_returns FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: store_returns store_returns_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_returns_update ON public.store_returns FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_reviews; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_reviews ENABLE ROW LEVEL SECURITY;

--
-- Name: store_reviews store_reviews_anon_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_reviews_anon_insert ON public.store_reviews FOR INSERT TO authenticated, anon WITH CHECK (((status = 'pending'::text) AND public.workspace_has_storefront(workspace_id) AND public.order_has_product(order_id, workspace_id, product_id)));


--
-- Name: store_reviews store_reviews_member_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_reviews_member_read ON public.store_reviews FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: store_reviews store_reviews_member_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_reviews_member_update ON public.store_reviews FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_rules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_rules ENABLE ROW LEVEL SECURITY;

--
-- Name: store_rules store_rules_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_rules_write ON public.store_rules TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_shipping_rules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_shipping_rules ENABLE ROW LEVEL SECURITY;

--
-- Name: store_shipping_rules store_shipping_rules_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_shipping_rules_read ON public.store_shipping_rules FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = store_shipping_rules.workspace_id) AND (m.user_id = auth.uid()) AND (m.deleted_at IS NULL)))));


--
-- Name: store_shipping_rules store_shipping_rules_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_shipping_rules_write ON public.store_shipping_rules TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));


--
-- Name: store_upsells; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_upsells ENABLE ROW LEVEL SECURITY;

--
-- Name: store_upsells store_upsells_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_upsells_delete ON public.store_upsells FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: store_upsells store_upsells_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_upsells_insert ON public.store_upsells FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_upsells store_upsells_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_upsells_read ON public.store_upsells FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: store_variants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.store_variants ENABLE ROW LEVEL SECURITY;

--
-- Name: store_variants store_variants_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_variants_delete ON public.store_variants FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: store_variants store_variants_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_variants_insert ON public.store_variants FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: store_variants store_variants_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_variants_read ON public.store_variants FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: store_variants store_variants_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY store_variants_update ON public.store_variants FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: telegram_bindings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.telegram_bindings ENABLE ROW LEVEL SECURITY;

--
-- Name: telegram_bindings telegram_bindings_owner_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY telegram_bindings_owner_read ON public.telegram_bindings FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));


--
-- Name: telegram_bindings telegram_bindings_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY telegram_bindings_update ON public.telegram_bindings FOR UPDATE USING (public.is_workspace_editor(workspace_id));


--
-- Name: telegram_bindings telegram_bindings_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY telegram_bindings_write ON public.telegram_bindings FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: vocab_values; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vocab_values ENABLE ROW LEVEL SECURITY;

--
-- Name: vocab_values vocab_values_admin_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vocab_values_admin_write ON public.vocab_values TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());


--
-- Name: vocab_values vocab_values_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY vocab_values_read ON public.vocab_values FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.user_id = auth.uid()) AND (m.deleted_at IS NULL)))));


--
-- Name: workflows; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workflows ENABLE ROW LEVEL SECURITY;

--
-- Name: workflows workflows_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workflows_delete ON public.workflows FOR DELETE TO authenticated USING (public.is_workspace_editor(workspace_id));


--
-- Name: workflows workflows_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workflows_read ON public.workflows FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id));


--
-- Name: workflows workflows_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workflows_update ON public.workflows FOR UPDATE TO authenticated USING (public.is_workspace_editor(workspace_id)) WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: workflows workflows_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workflows_write ON public.workflows FOR INSERT TO authenticated WITH CHECK (public.is_workspace_editor(workspace_id));


--
-- Name: workspace_invites; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;

--
-- Name: workspace_invites workspace_invites_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workspace_invites_delete ON public.workspace_invites FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));


--
-- Name: workspace_invites workspace_invites_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workspace_invites_read ON public.workspace_invites FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = workspace_invites.workspace_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::public.member_role, 'editor'::public.member_role])) AND (m.deleted_at IS NULL)))));


--
-- Name: workspace_invites workspace_invites_revoke; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workspace_invites_revoke ON public.workspace_invites FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = workspace_invites.workspace_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::public.member_role, 'editor'::public.member_role])) AND (m.deleted_at IS NULL))))) WITH CHECK (((EXISTS ( SELECT 1
   FROM public.memberships m
  WHERE ((m.workspace_id = workspace_invites.workspace_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::public.member_role, 'editor'::public.member_role])) AND (m.deleted_at IS NULL)))) AND ((role <> 'owner'::public.member_role) OR public.is_workspace_owner(workspace_id))));


--
-- Name: workspace_invites workspace_invites_write; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workspace_invites_write ON public.workspace_invites FOR INSERT TO authenticated WITH CHECK ((public.is_workspace_editor(workspace_id) AND ((role <> 'owner'::public.member_role) OR public.is_workspace_owner(workspace_id))));


--
-- Name: workspaces; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;

--
-- Name: workspaces ws_select; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ws_select ON public.workspaces FOR SELECT USING (public.is_workspace_member(id));


--
-- Name: workspaces ws_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY ws_update ON public.workspaces FOR UPDATE USING (public.is_workspace_owner(id)) WITH CHECK (public.is_workspace_owner(id));


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;


--
-- Name: FUNCTION accept_workspace_invite(p_token uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.accept_workspace_invite(p_token uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.accept_workspace_invite(p_token uuid) TO service_role;
GRANT ALL ON FUNCTION public.accept_workspace_invite(p_token uuid) TO authenticated;


--
-- Name: TABLE brand_brain_fields; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.brand_brain_fields TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.brand_brain_fields TO authenticated;
GRANT ALL ON TABLE public.brand_brain_fields TO service_role;


--
-- Name: FUNCTION approve_brand_brain_proposal(p_proposal uuid, p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.approve_brand_brain_proposal(p_proposal uuid, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.approve_brand_brain_proposal(p_proposal uuid, p_note text) TO authenticated;
GRANT ALL ON FUNCTION public.approve_brand_brain_proposal(p_proposal uuid, p_note text) TO service_role;


--
-- Name: FUNCTION archive_orders(p_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.archive_orders(p_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.archive_orders(p_ids uuid[]) TO service_role;
GRANT ALL ON FUNCTION public.archive_orders(p_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION audit_row_change(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.audit_row_change() FROM PUBLIC;
GRANT ALL ON FUNCTION public.audit_row_change() TO service_role;


--
-- Name: FUNCTION bb_write(p_project uuid, p_section text, p_field text, p_item text, p_value jsonb, p_tag public.claim_tag, p_source text, p_confidence public.confidence_level, p_reason text, p_author text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.bb_write(p_project uuid, p_section text, p_field text, p_item text, p_value jsonb, p_tag public.claim_tag, p_source text, p_confidence public.confidence_level, p_reason text, p_author text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.bb_write(p_project uuid, p_section text, p_field text, p_item text, p_value jsonb, p_tag public.claim_tag, p_source text, p_confidence public.confidence_level, p_reason text, p_author text) TO authenticated;
GRANT ALL ON FUNCTION public.bb_write(p_project uuid, p_section text, p_field text, p_item text, p_value jsonb, p_tag public.claim_tag, p_source text, p_confidence public.confidence_level, p_reason text, p_author text) TO service_role;


--
-- Name: FUNCTION cart_update(p_token text, p_lines jsonb, p_subtotal numeric, p_phone text, p_workspace uuid, p_store uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.cart_update(p_token text, p_lines jsonb, p_subtotal numeric, p_phone text, p_workspace uuid, p_store uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cart_update(p_token text, p_lines jsonb, p_subtotal numeric, p_phone text, p_workspace uuid, p_store uuid) TO service_role;
GRANT ALL ON FUNCTION public.cart_update(p_token text, p_lines jsonb, p_subtotal numeric, p_phone text, p_workspace uuid, p_store uuid) TO authenticated;
GRANT ALL ON FUNCTION public.cart_update(p_token text, p_lines jsonb, p_subtotal numeric, p_phone text, p_workspace uuid, p_store uuid) TO anon;


--
-- Name: FUNCTION check_refund_amount(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.check_refund_amount() FROM PUBLIC;
GRANT ALL ON FUNCTION public.check_refund_amount() TO service_role;


--
-- Name: FUNCTION cleanup_retention(p_dry_run boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.cleanup_retention(p_dry_run boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cleanup_retention(p_dry_run boolean) TO service_role;


--
-- Name: FUNCTION clear_product_stock_on_variant(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.clear_product_stock_on_variant() FROM PUBLIC;
GRANT ALL ON FUNCTION public.clear_product_stock_on_variant() TO service_role;


--
-- Name: FUNCTION customer_segment_members(p_segment uuid); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.customer_segment_members(p_segment uuid) TO authenticated;
GRANT ALL ON FUNCTION public.customer_segment_members(p_segment uuid) TO service_role;


--
-- Name: FUNCTION default_org_settings(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.default_org_settings() FROM PUBLIC;
GRANT ALL ON FUNCTION public.default_org_settings() TO service_role;


--
-- Name: FUNCTION default_org_usage(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.default_org_usage() FROM PUBLIC;
GRANT ALL ON FUNCTION public.default_org_usage() TO service_role;


--
-- Name: FUNCTION delete_my_account(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_my_account() TO service_role;
GRANT ALL ON FUNCTION public.delete_my_account() TO authenticated;


--
-- Name: FUNCTION fail_abandoned_runs(p_minutes integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.fail_abandoned_runs(p_minutes integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.fail_abandoned_runs(p_minutes integer) TO service_role;


--
-- Name: FUNCTION fill_stock_movement_product(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.fill_stock_movement_product() FROM PUBLIC;
GRANT ALL ON FUNCTION public.fill_stock_movement_product() TO service_role;


--
-- Name: FUNCTION forbid_audit_mutation(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.forbid_audit_mutation() TO authenticated;
GRANT ALL ON FUNCTION public.forbid_audit_mutation() TO service_role;


--
-- Name: FUNCTION forbid_history_mutation(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.forbid_history_mutation() TO authenticated;
GRANT ALL ON FUNCTION public.forbid_history_mutation() TO service_role;


--
-- Name: FUNCTION guard_brand_brain_field_key(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_brand_brain_field_key() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_brand_brain_field_key() TO service_role;


--
-- Name: FUNCTION guard_landing_page_options(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_landing_page_options() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_landing_page_options() TO service_role;


--
-- Name: FUNCTION guard_membership_update(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_membership_update() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_membership_update() TO service_role;


--
-- Name: FUNCTION guard_order_immutable_columns(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_order_immutable_columns() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_order_immutable_columns() TO service_role;


--
-- Name: FUNCTION guard_order_item_tenant(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_order_item_tenant() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_order_item_tenant() TO service_role;


--
-- Name: FUNCTION guard_order_money_columns(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_order_money_columns() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_order_money_columns() TO service_role;


--
-- Name: FUNCTION guard_order_status_transition(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_order_status_transition() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_order_status_transition() TO service_role;


--
-- Name: FUNCTION guard_product_stock(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_product_stock() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_product_stock() TO service_role;


--
-- Name: FUNCTION guard_proposal_field(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_proposal_field() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_proposal_field() TO service_role;


--
-- Name: FUNCTION guard_refund_cap(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_refund_cap() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_refund_cap() TO service_role;


--
-- Name: FUNCTION guard_return_needs_real_order(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_return_needs_real_order() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_return_needs_real_order() TO service_role;


--
-- Name: FUNCTION guard_return_order_status(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_return_order_status() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_return_order_status() TO service_role;


--
-- Name: FUNCTION guard_run_stage_transition(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.guard_run_stage_transition() TO authenticated;
GRANT ALL ON FUNCTION public.guard_run_stage_transition() TO service_role;


--
-- Name: FUNCTION guard_run_transition(); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.guard_run_transition() TO authenticated;
GRANT ALL ON FUNCTION public.guard_run_transition() TO service_role;


--
-- Name: FUNCTION guard_variant_delete(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_variant_delete() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_variant_delete() TO service_role;


--
-- Name: FUNCTION guard_workspace_invite_update(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guard_workspace_invite_update() FROM PUBLIC;
GRANT ALL ON FUNCTION public.guard_workspace_invite_update() TO service_role;


--
-- Name: FUNCTION handle_new_user(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
GRANT ALL ON FUNCTION public.handle_new_user() TO service_role;


--
-- Name: FUNCTION has_permission(p_org uuid, p_permission text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.has_permission(p_org uuid, p_permission text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_permission(p_org uuid, p_permission text) TO authenticated;
GRANT ALL ON FUNCTION public.has_permission(p_org uuid, p_permission text) TO service_role;


--
-- Name: FUNCTION is_org_member(p_org uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_org_member(p_org uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_org_member(p_org uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_org_member(p_org uuid) TO service_role;


--
-- Name: FUNCTION is_platform_admin(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_platform_admin() TO authenticated;
GRANT ALL ON FUNCTION public.is_platform_admin() TO service_role;


--
-- Name: FUNCTION is_workspace_editor(p_workspace uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_workspace_editor(p_workspace uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_workspace_editor(p_workspace uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_workspace_editor(p_workspace uuid) TO service_role;


--
-- Name: FUNCTION is_workspace_member(p_workspace uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_workspace_member(p_workspace uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_workspace_member(p_workspace uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_workspace_member(p_workspace uuid) TO service_role;


--
-- Name: FUNCTION is_workspace_owner(p_workspace uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_workspace_owner(p_workspace uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_workspace_owner(p_workspace uuid) TO authenticated;
GRANT ALL ON FUNCTION public.is_workspace_owner(p_workspace uuid) TO service_role;


--
-- Name: FUNCTION landing_orders_set_no(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.landing_orders_set_no() FROM PUBLIC;
GRANT ALL ON FUNCTION public.landing_orders_set_no() TO service_role;


--
-- Name: FUNCTION landing_page_belongs(p_page uuid, p_ws uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.landing_page_belongs(p_page uuid, p_ws uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.landing_page_belongs(p_page uuid, p_ws uuid) TO authenticated;
GRANT ALL ON FUNCTION public.landing_page_belongs(p_page uuid, p_ws uuid) TO service_role;


--
-- Name: FUNCTION landing_pages_slug_sync(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.landing_pages_slug_sync() FROM PUBLIC;
GRANT ALL ON FUNCTION public.landing_pages_slug_sync() TO service_role;


--
-- Name: FUNCTION my_sessions(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.my_sessions() FROM PUBLIC;
GRANT ALL ON FUNCTION public.my_sessions() TO service_role;
GRANT ALL ON FUNCTION public.my_sessions() TO authenticated;


--
-- Name: FUNCTION next_order_no(p_ws uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.next_order_no(p_ws uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.next_order_no(p_ws uuid) TO service_role;


--
-- Name: FUNCTION normalized_phone(raw text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.normalized_phone(raw text) TO authenticated;
GRANT ALL ON FUNCTION public.normalized_phone(raw text) TO service_role;


--
-- Name: FUNCTION notify_new_order(p_ws uuid, p_title text, p_body text, p_order_no bigint, p_total numeric); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.notify_new_order(p_ws uuid, p_title text, p_body text, p_order_no bigint, p_total numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION public.notify_new_order(p_ws uuid, p_title text, p_body text, p_order_no bigint, p_total numeric) TO service_role;


--
-- Name: FUNCTION order_email(p_order uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.order_email(p_order uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.order_email(p_order uuid) TO service_role;
GRANT ALL ON FUNCTION public.order_email(p_order uuid) TO authenticated;


--
-- Name: FUNCTION order_has_product(p_order uuid, p_ws uuid, p_product uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.order_has_product(p_order uuid, p_ws uuid, p_product uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.order_has_product(p_order uuid, p_ws uuid, p_product uuid) TO service_role;
GRANT ALL ON FUNCTION public.order_has_product(p_order uuid, p_ws uuid, p_product uuid) TO authenticated;


--
-- Name: FUNCTION order_item_stock_apply(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.order_item_stock_apply() FROM PUBLIC;
GRANT ALL ON FUNCTION public.order_item_stock_apply() TO service_role;


--
-- Name: FUNCTION order_items_stock_reverse(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.order_items_stock_reverse() FROM PUBLIC;
GRANT ALL ON FUNCTION public.order_items_stock_reverse() TO service_role;


--
-- Name: FUNCTION order_place(p_row jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.order_place(p_row jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) FROM PUBLIC;
GRANT ALL ON FUNCTION public.order_place(p_row jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) TO service_role;
GRANT ALL ON FUNCTION public.order_place(p_row jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) TO anon;
GRANT ALL ON FUNCTION public.order_place(p_row jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) TO authenticated;


--
-- Name: FUNCTION order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) FROM PUBLIC;
GRANT ALL ON FUNCTION public.order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) TO service_role;
GRANT ALL ON FUNCTION public.order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) TO authenticated;
GRANT ALL ON FUNCTION public.order_place(p_row jsonb, p_lines jsonb, p_phone_limit integer, p_ip_limit integer, p_window interval) TO anon;


--
-- Name: FUNCTION order_stock_apply(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.order_stock_apply() FROM PUBLIC;
GRANT ALL ON FUNCTION public.order_stock_apply() TO service_role;


--
-- Name: FUNCTION order_stock_reverse(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.order_stock_reverse() FROM PUBLIC;
GRANT ALL ON FUNCTION public.order_stock_reverse() TO service_role;


--
-- Name: FUNCTION orders_page(p_tab text, p_search text, p_limit integer, p_offset integer, p_sort text, p_status text, p_payment text, p_from date, p_to date, p_archived boolean, p_workspace_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.orders_page(p_tab text, p_search text, p_limit integer, p_offset integer, p_sort text, p_status text, p_payment text, p_from date, p_to date, p_archived boolean, p_workspace_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.orders_page(p_tab text, p_search text, p_limit integer, p_offset integer, p_sort text, p_status text, p_payment text, p_from date, p_to date, p_archived boolean, p_workspace_id uuid) TO service_role;
GRANT ALL ON FUNCTION public.orders_page(p_tab text, p_search text, p_limit integer, p_offset integer, p_sort text, p_status text, p_payment text, p_from date, p_to date, p_archived boolean, p_workspace_id uuid) TO authenticated;


--
-- Name: FUNCTION organization_quota_left(p_org uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.organization_quota_left(p_org uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.organization_quota_left(p_org uuid) TO service_role;
GRANT ALL ON FUNCTION public.organization_quota_left(p_org uuid) TO authenticated;


--
-- Name: FUNCTION phone_key(raw text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.phone_key(raw text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.phone_key(raw text) TO service_role;
GRANT ALL ON FUNCTION public.phone_key(raw text) TO anon;
GRANT ALL ON FUNCTION public.phone_key(raw text) TO authenticated;


--
-- Name: FUNCTION plugins_seed_builtin(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.plugins_seed_builtin() FROM PUBLIC;
GRANT ALL ON FUNCTION public.plugins_seed_builtin() TO service_role;
GRANT ALL ON FUNCTION public.plugins_seed_builtin() TO authenticated;


--
-- Name: FUNCTION plugins_seed_builtin(target_workspace uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.plugins_seed_builtin(target_workspace uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.plugins_seed_builtin(target_workspace uuid) TO service_role;
GRANT ALL ON FUNCTION public.plugins_seed_builtin(target_workspace uuid) TO authenticated;


--
-- Name: FUNCTION product_belongs(p_product uuid, p_ws uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.product_belongs(p_product uuid, p_ws uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.product_belongs(p_product uuid, p_ws uuid) TO authenticated;
GRANT ALL ON FUNCTION public.product_belongs(p_product uuid, p_ws uuid) TO service_role;


--
-- Name: TABLE purchase_orders; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.purchase_orders TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.purchase_orders TO authenticated;
GRANT ALL ON TABLE public.purchase_orders TO service_role;


--
-- Name: FUNCTION purchase_order_receive(p_po uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.purchase_order_receive(p_po uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.purchase_order_receive(p_po uuid) TO authenticated;
GRANT ALL ON FUNCTION public.purchase_order_receive(p_po uuid) TO service_role;


--
-- Name: FUNCTION record_landing_page_version(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.record_landing_page_version() FROM PUBLIC;
GRANT ALL ON FUNCTION public.record_landing_page_version() TO service_role;


--
-- Name: FUNCTION record_model_usage(p_organization_id uuid, p_workspace_id uuid, p_run_id uuid, p_model text, p_tokens_in integer, p_tokens_out integer, p_cost_usd numeric); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.record_model_usage(p_organization_id uuid, p_workspace_id uuid, p_run_id uuid, p_model text, p_tokens_in integer, p_tokens_out integer, p_cost_usd numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION public.record_model_usage(p_organization_id uuid, p_workspace_id uuid, p_run_id uuid, p_model text, p_tokens_in integer, p_tokens_out integer, p_cost_usd numeric) TO service_role;
GRANT ALL ON FUNCTION public.record_model_usage(p_organization_id uuid, p_workspace_id uuid, p_run_id uuid, p_model text, p_tokens_in integer, p_tokens_out integer, p_cost_usd numeric) TO authenticated;


--
-- Name: FUNCTION reject_brand_brain_proposal(p_proposal uuid, p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.reject_brand_brain_proposal(p_proposal uuid, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reject_brand_brain_proposal(p_proposal uuid, p_note text) TO authenticated;
GRANT ALL ON FUNCTION public.reject_brand_brain_proposal(p_proposal uuid, p_note text) TO service_role;


--
-- Name: FUNCTION restore_landing_page(p_page uuid, p_version uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.restore_landing_page(p_page uuid, p_version uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.restore_landing_page(p_page uuid, p_version uuid) TO service_role;
GRANT ALL ON FUNCTION public.restore_landing_page(p_page uuid, p_version uuid) TO authenticated;


--
-- Name: FUNCTION sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone) TO authenticated;
GRANT ALL ON FUNCTION public.sales_report(p_workspace uuid, p_from timestamp with time zone, p_to timestamp with time zone) TO service_role;


--
-- Name: FUNCTION save_store_options(p_page uuid, p_options jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.save_store_options(p_page uuid, p_options jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_store_options(p_page uuid, p_options jsonb) TO service_role;
GRANT ALL ON FUNCTION public.save_store_options(p_page uuid, p_options jsonb) TO authenticated;


--
-- Name: FUNCTION seed_agents_on_workspace(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.seed_agents_on_workspace() FROM PUBLIC;
GRANT ALL ON FUNCTION public.seed_agents_on_workspace() TO service_role;


--
-- Name: FUNCTION seed_builtin_agents(p_workspace uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.seed_builtin_agents(p_workspace uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.seed_builtin_agents(p_workspace uuid) TO service_role;


--
-- Name: FUNCTION seed_shipping_rates(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.seed_shipping_rates() FROM PUBLIC;
GRANT ALL ON FUNCTION public.seed_shipping_rates() TO service_role;


--
-- Name: FUNCTION set_tenant_columns(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_tenant_columns() FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_tenant_columns() TO service_role;


--
-- Name: FUNCTION stale_later_stages(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.stale_later_stages() FROM PUBLIC;
GRANT ALL ON FUNCTION public.stale_later_stages() TO service_role;


--
-- Name: FUNCTION stall_stale_runs(p_minutes integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.stall_stale_runs(p_minutes integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.stall_stale_runs(p_minutes integer) TO service_role;


--
-- Name: FUNCTION stamp_created_by(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.stamp_created_by() FROM PUBLIC;
GRANT ALL ON FUNCTION public.stamp_created_by() TO service_role;


--
-- Name: FUNCTION stock_adjust(p_workspace uuid, p_product uuid, p_variant uuid, p_delta integer, p_reason text, p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.stock_adjust(p_workspace uuid, p_product uuid, p_variant uuid, p_delta integer, p_reason text, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.stock_adjust(p_workspace uuid, p_product uuid, p_variant uuid, p_delta integer, p_reason text, p_note text) TO service_role;
GRANT ALL ON FUNCTION public.stock_adjust(p_workspace uuid, p_product uuid, p_variant uuid, p_delta integer, p_reason text, p_note text) TO authenticated;


--
-- Name: FUNCTION stock_adjustment_ledger(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.stock_adjustment_ledger() FROM PUBLIC;
GRANT ALL ON FUNCTION public.stock_adjustment_ledger() TO service_role;


--
-- Name: FUNCTION stock_opening_ledger(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.stock_opening_ledger() FROM PUBLIC;
GRANT ALL ON FUNCTION public.stock_opening_ledger() TO service_role;


--
-- Name: FUNCTION stock_take(p_workspace uuid, p_product uuid, p_variant uuid, p_qty integer, p_ref uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.stock_take(p_workspace uuid, p_product uuid, p_variant uuid, p_qty integer, p_ref uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.stock_take(p_workspace uuid, p_product uuid, p_variant uuid, p_qty integer, p_ref uuid) TO service_role;


--
-- Name: FUNCTION store_carts_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.store_carts_guard() FROM PUBLIC;
GRANT ALL ON FUNCTION public.store_carts_guard() TO service_role;


--
-- Name: FUNCTION store_posts_for_slug(p_slug text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.store_posts_for_slug(p_slug text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.store_posts_for_slug(p_slug text) TO authenticated;
GRANT ALL ON FUNCTION public.store_posts_for_slug(p_slug text) TO service_role;
GRANT ALL ON FUNCTION public.store_posts_for_slug(p_slug text) TO anon;


--
-- Name: TABLE store_returns; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.store_returns TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_returns TO authenticated;
GRANT ALL ON TABLE public.store_returns TO service_role;


--
-- Name: FUNCTION store_return_set_status(p_return uuid, p_status text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.store_return_set_status(p_return uuid, p_status text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.store_return_set_status(p_return uuid, p_status text) TO authenticated;
GRANT ALL ON FUNCTION public.store_return_set_status(p_return uuid, p_status text) TO service_role;


--
-- Name: FUNCTION store_reviews_for_slug(p_slug text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.store_reviews_for_slug(p_slug text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.store_reviews_for_slug(p_slug text) TO authenticated;
GRANT ALL ON FUNCTION public.store_reviews_for_slug(p_slug text) TO service_role;
GRANT ALL ON FUNCTION public.store_reviews_for_slug(p_slug text) TO anon;


--
-- Name: FUNCTION store_rules(p_ws uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.store_rules(p_ws uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.store_rules(p_ws uuid) TO service_role;
GRANT ALL ON FUNCTION public.store_rules(p_ws uuid) TO anon;
GRANT ALL ON FUNCTION public.store_rules(p_ws uuid) TO authenticated;


--
-- Name: FUNCTION store_shipping_rates(p_ws uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.store_shipping_rates(p_ws uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.store_shipping_rates(p_ws uuid) TO authenticated;
GRANT ALL ON FUNCTION public.store_shipping_rates(p_ws uuid) TO service_role;
GRANT ALL ON FUNCTION public.store_shipping_rates(p_ws uuid) TO anon;


--
-- Name: FUNCTION store_shipping_rules(p_ws uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.store_shipping_rules(p_ws uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.store_shipping_rules(p_ws uuid) TO service_role;
GRANT ALL ON FUNCTION public.store_shipping_rules(p_ws uuid) TO anon;
GRANT ALL ON FUNCTION public.store_shipping_rules(p_ws uuid) TO authenticated;


--
-- Name: FUNCTION sync_order_refund_state(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.sync_order_refund_state() FROM PUBLIC;
GRANT ALL ON FUNCTION public.sync_order_refund_state() TO service_role;


--
-- Name: FUNCTION sync_org_member(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.sync_org_member() FROM PUBLIC;
GRANT ALL ON FUNCTION public.sync_org_member() TO service_role;


--
-- Name: FUNCTION touch_membership_row(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.touch_membership_row() FROM PUBLIC;
GRANT ALL ON FUNCTION public.touch_membership_row() TO service_role;


--
-- Name: FUNCTION track_order(p_slug text, p_number text, p_phone text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.track_order(p_slug text, p_number text, p_phone text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.track_order(p_slug text, p_number text, p_phone text) TO service_role;
GRANT ALL ON FUNCTION public.track_order(p_slug text, p_number text, p_phone text) TO anon;
GRANT ALL ON FUNCTION public.track_order(p_slug text, p_number text, p_phone text) TO authenticated;


--
-- Name: FUNCTION unarchive_landing_page(p_page uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.unarchive_landing_page(p_page uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.unarchive_landing_page(p_page uuid) TO service_role;
GRANT ALL ON FUNCTION public.unarchive_landing_page(p_page uuid) TO authenticated;


--
-- Name: FUNCTION workspace_has_published_store(p_ws uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.workspace_has_published_store(p_ws uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.workspace_has_published_store(p_ws uuid) TO service_role;
GRANT ALL ON FUNCTION public.workspace_has_published_store(p_ws uuid) TO authenticated;


--
-- Name: FUNCTION workspace_has_store(p_ws uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.workspace_has_store(p_ws uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.workspace_has_store(p_ws uuid) TO authenticated;
GRANT ALL ON FUNCTION public.workspace_has_store(p_ws uuid) TO service_role;


--
-- Name: FUNCTION workspace_has_storefront(p_ws uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.workspace_has_storefront(p_ws uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.workspace_has_storefront(p_ws uuid) TO service_role;
GRANT ALL ON FUNCTION public.workspace_has_storefront(p_ws uuid) TO authenticated;


--
-- Name: FUNCTION workspace_members(p_workspace uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.workspace_members(p_workspace uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.workspace_members(p_workspace uuid) TO service_role;
GRANT ALL ON FUNCTION public.workspace_members(p_workspace uuid) TO authenticated;


--
-- Name: TABLE account_closure; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.account_closure TO authenticated;
GRANT ALL ON TABLE public.account_closure TO service_role;


--
-- Name: TABLE agent_catalog; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.agent_catalog TO service_role;


--
-- Name: TABLE agent_definitions; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.agent_definitions TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.agent_definitions TO authenticated;
GRANT ALL ON TABLE public.agent_definitions TO service_role;


--
-- Name: TABLE agent_seed_failures; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.agent_seed_failures TO service_role;


--
-- Name: SEQUENCE agent_seed_failures_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.agent_seed_failures_id_seq TO authenticated;
GRANT SELECT,USAGE ON SEQUENCE public.agent_seed_failures_id_seq TO service_role;


--
-- Name: TABLE agent_versions; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.agent_versions TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.agent_versions TO authenticated;
GRANT ALL ON TABLE public.agent_versions TO service_role;


--
-- Name: TABLE approvals; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.approvals TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.approvals TO authenticated;
GRANT ALL ON TABLE public.approvals TO service_role;


--
-- Name: TABLE audit_log; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.audit_log TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.audit_log TO authenticated;
GRANT ALL ON TABLE public.audit_log TO service_role;


--
-- Name: SEQUENCE audit_log_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.audit_log_id_seq TO authenticated;
GRANT SELECT,USAGE ON SEQUENCE public.audit_log_id_seq TO service_role;


--
-- Name: TABLE benchmark_cases; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.benchmark_cases TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.benchmark_cases TO authenticated;
GRANT ALL ON TABLE public.benchmark_cases TO service_role;


--
-- Name: TABLE benchmark_runs; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.benchmark_runs TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.benchmark_runs TO authenticated;
GRANT ALL ON TABLE public.benchmark_runs TO service_role;


--
-- Name: TABLE blocked_phones; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.blocked_phones TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.blocked_phones TO authenticated;
GRANT ALL ON TABLE public.blocked_phones TO service_role;


--
-- Name: TABLE brain_suggestions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.brain_suggestions TO authenticated;
GRANT ALL ON TABLE public.brain_suggestions TO service_role;


--
-- Name: TABLE brand_brain_conflicts; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.brand_brain_conflicts TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.brand_brain_conflicts TO authenticated;
GRANT ALL ON TABLE public.brand_brain_conflicts TO service_role;


--
-- Name: TABLE brand_brain_field_defs; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.brand_brain_field_defs TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.brand_brain_field_defs TO authenticated;
GRANT ALL ON TABLE public.brand_brain_field_defs TO service_role;


--
-- Name: TABLE brand_brain_proposals; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.brand_brain_proposals TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.brand_brain_proposals TO authenticated;
GRANT ALL ON TABLE public.brand_brain_proposals TO service_role;


--
-- Name: TABLE brand_brain_sections; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.brand_brain_sections TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.brand_brain_sections TO authenticated;
GRANT ALL ON TABLE public.brand_brain_sections TO service_role;


--
-- Name: TABLE brand_brain_versions; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.brand_brain_versions TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.brand_brain_versions TO authenticated;
GRANT ALL ON TABLE public.brand_brain_versions TO service_role;


--
-- Name: TABLE ceo_memory; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.ceo_memory TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.ceo_memory TO authenticated;
GRANT ALL ON TABLE public.ceo_memory TO service_role;


--
-- Name: TABLE chain_runs_archive; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.chain_runs_archive TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.chain_runs_archive TO authenticated;
GRANT ALL ON TABLE public.chain_runs_archive TO service_role;


--
-- Name: TABLE clients; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.clients TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.clients TO authenticated;
GRANT ALL ON TABLE public.clients TO service_role;


--
-- Name: TABLE copy_drafts; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.copy_drafts TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.copy_drafts TO authenticated;
GRANT ALL ON TABLE public.copy_drafts TO service_role;


--
-- Name: TABLE coupon_redemptions; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.coupon_redemptions TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.coupon_redemptions TO authenticated;
GRANT ALL ON TABLE public.coupon_redemptions TO service_role;


--
-- Name: TABLE coupons; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.coupons TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.coupons TO authenticated;
GRANT ALL ON TABLE public.coupons TO service_role;


--
-- Name: TABLE customer_segments; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.customer_segments TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.customer_segments TO authenticated;
GRANT ALL ON TABLE public.customer_segments TO service_role;


--
-- Name: TABLE experiment_variants; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.experiment_variants TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.experiment_variants TO authenticated;
GRANT ALL ON TABLE public.experiment_variants TO service_role;


--
-- Name: TABLE experiments; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.experiments TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.experiments TO authenticated;
GRANT ALL ON TABLE public.experiments TO service_role;


--
-- Name: TABLE feature_flags; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.feature_flags TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.feature_flags TO authenticated;
GRANT ALL ON TABLE public.feature_flags TO service_role;


--
-- Name: TABLE frameworks; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.frameworks TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.frameworks TO authenticated;
GRANT ALL ON TABLE public.frameworks TO service_role;


--
-- Name: TABLE hook_templates; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.hook_templates TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.hook_templates TO authenticated;
GRANT ALL ON TABLE public.hook_templates TO service_role;


--
-- Name: TABLE jobs; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.jobs TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.jobs TO authenticated;
GRANT ALL ON TABLE public.jobs TO service_role;


--
-- Name: TABLE landing_brief_generations; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.landing_brief_generations TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.landing_brief_generations TO authenticated;
GRANT ALL ON TABLE public.landing_brief_generations TO service_role;


--
-- Name: TABLE landing_order_items; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.landing_order_items TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.landing_order_items TO authenticated;
GRANT ALL ON TABLE public.landing_order_items TO service_role;


--
-- Name: TABLE landing_orders; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,MAINTAIN ON TABLE public.landing_orders TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.landing_orders TO authenticated;
GRANT ALL ON TABLE public.landing_orders TO service_role;


--
-- Name: COLUMN landing_orders.id; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(id) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.landing_id; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(landing_id) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.name; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(name) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.phone; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(phone) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.governorate; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(governorate) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.address; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(address) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.bundle; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(bundle) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.status; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(status) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.created_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(created_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.total; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(total) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.confirmed_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(confirmed_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.shipped_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(shipped_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.delivered_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(delivered_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.returned_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(returned_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.cancelled_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(cancelled_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.ship_attempts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(ship_attempts) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.courier; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(courier) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.cod_collected; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(cod_collected) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.workspace_id; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(workspace_id) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.notes; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(notes) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.shipping; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(shipping) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.waybill_no; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(waybill_no) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.waybill_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(waybill_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.payment_status; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(payment_status) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.viewed_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(viewed_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.notes_shared; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(notes_shared) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.campaign_source; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(campaign_source) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.campaign_name; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(campaign_name) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.session_source; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(session_source) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.session_seconds; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(session_seconds) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.sessions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(sessions) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.first_seen_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(first_seen_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.order_no; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(order_no) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.spam_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(spam_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.spam_by; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(spam_by) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.quantity; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(quantity) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.unit_price; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(unit_price) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.source; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(source) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.variant_id; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(variant_id) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.archived_at; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(archived_at) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.payment_method; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(payment_method) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.product_id; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(product_id) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.discount; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(discount) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.coupon_code; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(coupon_code) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.fee; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(fee) ON TABLE public.landing_orders TO authenticated;


--
-- Name: COLUMN landing_orders.channel; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT(channel) ON TABLE public.landing_orders TO authenticated;


--
-- Name: TABLE landing_orders_scope_audit; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.landing_orders_scope_audit TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.landing_orders_scope_audit TO authenticated;
GRANT ALL ON TABLE public.landing_orders_scope_audit TO service_role;


--
-- Name: TABLE landing_page_versions; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.landing_page_versions TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.landing_page_versions TO authenticated;
GRANT ALL ON TABLE public.landing_page_versions TO service_role;


--
-- Name: TABLE landing_pages; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,MAINTAIN ON TABLE public.landing_pages TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.landing_pages TO authenticated;
GRANT ALL ON TABLE public.landing_pages TO service_role;


--
-- Name: TABLE landing_templates; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.landing_templates TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.landing_templates TO authenticated;
GRANT ALL ON TABLE public.landing_templates TO service_role;


--
-- Name: TABLE layer_runs; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.layer_runs TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.layer_runs TO authenticated;
GRANT ALL ON TABLE public.layer_runs TO service_role;


--
-- Name: TABLE memberships; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.memberships TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.memberships TO authenticated;
GRANT ALL ON TABLE public.memberships TO service_role;


--
-- Name: TABLE notification_reads; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.notification_reads TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.notification_reads TO authenticated;
GRANT ALL ON TABLE public.notification_reads TO service_role;


--
-- Name: TABLE notifications; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.notifications TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.notifications TO authenticated;
GRANT ALL ON TABLE public.notifications TO service_role;


--
-- Name: TABLE order_contacts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.order_contacts TO authenticated;
GRANT ALL ON TABLE public.order_contacts TO service_role;


--
-- Name: TABLE order_counters; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.order_counters TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.order_counters TO authenticated;
GRANT ALL ON TABLE public.order_counters TO service_role;


--
-- Name: TABLE order_emails; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.order_emails TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.order_emails TO authenticated;
GRANT ALL ON TABLE public.order_emails TO service_role;


--
-- Name: TABLE order_ips; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.order_ips TO authenticated;
GRANT ALL ON TABLE public.order_ips TO service_role;


--
-- Name: TABLE order_limit_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.order_limit_events TO service_role;
GRANT SELECT ON TABLE public.order_limit_events TO authenticated;


--
-- Name: SEQUENCE order_limit_events_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.order_limit_events_id_seq TO authenticated;
GRANT SELECT,USAGE ON SEQUENCE public.order_limit_events_id_seq TO service_role;


--
-- Name: TABLE order_phone_history; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,MAINTAIN ON TABLE public.order_phone_history TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.order_phone_history TO authenticated;
GRANT ALL ON TABLE public.order_phone_history TO service_role;


--
-- Name: TABLE order_tracking_events; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.order_tracking_events TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.order_tracking_events TO authenticated;
GRANT ALL ON TABLE public.order_tracking_events TO service_role;


--
-- Name: TABLE org_members; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.org_members TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.org_members TO authenticated;
GRANT ALL ON TABLE public.org_members TO service_role;


--
-- Name: TABLE organization_api_keys; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.organization_api_keys TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.organization_api_keys TO authenticated;
GRANT ALL ON TABLE public.organization_api_keys TO service_role;


--
-- Name: TABLE organization_flags; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.organization_flags TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.organization_flags TO authenticated;
GRANT ALL ON TABLE public.organization_flags TO service_role;


--
-- Name: TABLE organization_settings; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.organization_settings TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.organization_settings TO authenticated;
GRANT ALL ON TABLE public.organization_settings TO service_role;


--
-- Name: TABLE organization_usage; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.organization_usage TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.organization_usage TO authenticated;
GRANT ALL ON TABLE public.organization_usage TO service_role;


--
-- Name: TABLE organizations; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.organizations TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.organizations TO authenticated;
GRANT ALL ON TABLE public.organizations TO service_role;


--
-- Name: TABLE peer_reviews; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.peer_reviews TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.peer_reviews TO authenticated;
GRANT ALL ON TABLE public.peer_reviews TO service_role;


--
-- Name: TABLE permissions; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.permissions TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.permissions TO authenticated;
GRANT ALL ON TABLE public.permissions TO service_role;


--
-- Name: TABLE playbooks; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.playbooks TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.playbooks TO authenticated;
GRANT ALL ON TABLE public.playbooks TO service_role;


--
-- Name: TABLE plugin_runs; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.plugin_runs TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.plugin_runs TO authenticated;
GRANT ALL ON TABLE public.plugin_runs TO service_role;


--
-- Name: TABLE plugins; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.plugins TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.plugins TO authenticated;
GRANT ALL ON TABLE public.plugins TO service_role;


--
-- Name: TABLE product_costs; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.product_costs TO authenticated;
GRANT ALL ON TABLE public.product_costs TO service_role;


--
-- Name: TABLE project_assets; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.project_assets TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.project_assets TO authenticated;
GRANT ALL ON TABLE public.project_assets TO service_role;


--
-- Name: TABLE project_files; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.project_files TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.project_files TO authenticated;
GRANT ALL ON TABLE public.project_files TO service_role;


--
-- Name: TABLE project_plans; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.project_plans TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.project_plans TO authenticated;
GRANT ALL ON TABLE public.project_plans TO service_role;


--
-- Name: TABLE projects; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.projects TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.projects TO authenticated;
GRANT ALL ON TABLE public.projects TO service_role;


--
-- Name: TABLE prompt_registry; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.prompt_registry TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.prompt_registry TO authenticated;
GRANT ALL ON TABLE public.prompt_registry TO service_role;


--
-- Name: TABLE prompt_runs; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.prompt_runs TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.prompt_runs TO authenticated;
GRANT ALL ON TABLE public.prompt_runs TO service_role;


--
-- Name: TABLE purchase_order_items; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.purchase_order_items TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.purchase_order_items TO authenticated;
GRANT ALL ON TABLE public.purchase_order_items TO service_role;


--
-- Name: TABLE push_subscriptions; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.push_subscriptions TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.push_subscriptions TO authenticated;
GRANT ALL ON TABLE public.push_subscriptions TO service_role;


--
-- Name: TABLE role_permissions; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.role_permissions TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.role_permissions TO authenticated;
GRANT ALL ON TABLE public.role_permissions TO service_role;


--
-- Name: TABLE roles; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.roles TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.roles TO authenticated;
GRANT ALL ON TABLE public.roles TO service_role;


--
-- Name: TABLE run_stages; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.run_stages TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.run_stages TO authenticated;
GRANT ALL ON TABLE public.run_stages TO service_role;


--
-- Name: TABLE runs; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.runs TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.runs TO authenticated;
GRANT ALL ON TABLE public.runs TO service_role;


--
-- Name: TABLE run_totals; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.run_totals TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.run_totals TO authenticated;
GRANT ALL ON TABLE public.run_totals TO service_role;


--
-- Name: TABLE schedules; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.schedules TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.schedules TO authenticated;
GRANT ALL ON TABLE public.schedules TO service_role;


--
-- Name: TABLE settings; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.settings TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.settings TO authenticated;
GRANT ALL ON TABLE public.settings TO service_role;


--
-- Name: TABLE shipping_rates; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.shipping_rates TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.shipping_rates TO authenticated;
GRANT ALL ON TABLE public.shipping_rates TO service_role;


--
-- Name: TABLE stage_calls; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.stage_calls TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.stage_calls TO authenticated;
GRANT ALL ON TABLE public.stage_calls TO service_role;


--
-- Name: TABLE stage_output_versions; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.stage_output_versions TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.stage_output_versions TO authenticated;
GRANT ALL ON TABLE public.stage_output_versions TO service_role;


--
-- Name: TABLE stage_outputs; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.stage_outputs TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.stage_outputs TO authenticated;
GRANT ALL ON TABLE public.stage_outputs TO service_role;


--
-- Name: TABLE stock_movements; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.stock_movements TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.stock_movements TO authenticated;
GRANT ALL ON TABLE public.stock_movements TO service_role;


--
-- Name: TABLE store_carts; Type: ACL; Schema: public; Owner: -
--

GRANT INSERT,MAINTAIN ON TABLE public.store_carts TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_carts TO authenticated;
GRANT ALL ON TABLE public.store_carts TO service_role;


--
-- Name: TABLE store_domains; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.store_domains TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_domains TO authenticated;
GRANT ALL ON TABLE public.store_domains TO service_role;


--
-- Name: TABLE store_posts; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.store_posts TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_posts TO authenticated;
GRANT ALL ON TABLE public.store_posts TO service_role;


--
-- Name: TABLE store_posts_public; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.store_posts_public TO service_role;
GRANT SELECT ON TABLE public.store_posts_public TO authenticated;


--
-- Name: TABLE store_products; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,MAINTAIN ON TABLE public.store_products TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_products TO authenticated;
GRANT ALL ON TABLE public.store_products TO service_role;


--
-- Name: TABLE store_return_items; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.store_return_items TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_return_items TO authenticated;
GRANT ALL ON TABLE public.store_return_items TO service_role;


--
-- Name: TABLE store_reviews; Type: ACL; Schema: public; Owner: -
--

GRANT INSERT,MAINTAIN ON TABLE public.store_reviews TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_reviews TO authenticated;
GRANT ALL ON TABLE public.store_reviews TO service_role;


--
-- Name: TABLE store_rules; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.store_rules TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_rules TO authenticated;
GRANT ALL ON TABLE public.store_rules TO service_role;


--
-- Name: TABLE store_shipping_rules; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.store_shipping_rules TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_shipping_rules TO authenticated;
GRANT ALL ON TABLE public.store_shipping_rules TO service_role;


--
-- Name: TABLE store_upsells; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.store_upsells TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_upsells TO authenticated;
GRANT ALL ON TABLE public.store_upsells TO service_role;


--
-- Name: TABLE store_variants; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,MAINTAIN ON TABLE public.store_variants TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.store_variants TO authenticated;
GRANT ALL ON TABLE public.store_variants TO service_role;


--
-- Name: TABLE telegram_bindings; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.telegram_bindings TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.telegram_bindings TO authenticated;
GRANT ALL ON TABLE public.telegram_bindings TO service_role;


--
-- Name: TABLE vocab_values; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.vocab_values TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.vocab_values TO authenticated;
GRANT ALL ON TABLE public.vocab_values TO service_role;


--
-- Name: SEQUENCE vocab_values_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.vocab_values_id_seq TO authenticated;
GRANT SELECT,USAGE ON SEQUENCE public.vocab_values_id_seq TO service_role;


--
-- Name: TABLE workflows; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.workflows TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.workflows TO authenticated;
GRANT ALL ON TABLE public.workflows TO service_role;


--
-- Name: TABLE workspace_invites; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.workspace_invites TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.workspace_invites TO authenticated;
GRANT ALL ON TABLE public.workspace_invites TO service_role;


--
-- Name: TABLE workspaces; Type: ACL; Schema: public; Owner: -
--

GRANT MAINTAIN ON TABLE public.workspaces TO anon;
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE public.workspaces TO authenticated;
GRANT ALL ON TABLE public.workspaces TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,USAGE ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,USAGE ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,MAINTAIN ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO postgres;
-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO anon;
-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
-- [baseline] معطّل: postgres مش مالك الـdefault ACL بتاع supabase_admin، والسطر ده بيرمي permission denied
-- ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO service_role;




