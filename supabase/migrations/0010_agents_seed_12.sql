-- 0010_agents_seed_12 — **متجاوَز**. الكتالوج ده (`stage_1…stage_12`) **عمره ما اشتغل** على ولا مساحة.
-- المصدر الوحيد للكتالوج بقى `lib/agents/catalog.ts` (٢٠ مفتاح `agent_8…agent_27`) + `agent_catalog`
-- و`seed_builtin_agents(workspace_id)` في القاعدة. متشغّلوش، ومتضيفوش تعريفات هنا.
-- 0010_agents_seed_12 — the 12-agent roster from the user's MMA-SPEC.
-- ALTERNATIVE to 0009: apply exactly one of 0009 (23 agents) or 0010 (12 agents),
-- never both, until the user settles which roster is authoritative.

do $$
declare
  v_ws uuid;
  v_org uuid;
  v_def uuid;
begin
  select m.workspace_id, m.organization_id into v_ws, v_org
    from memberships m where m.deleted_at is null order by m.created_at limit 1;
  if v_ws is null then raise notice '0010 skipped: no workspace yet'; return; end if;

  -- 1 — Market & audience research
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_1', 'Market & audience research', 1, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, 'problems ranked, segments, JTBD, awareness levels, pains, desires, objections, triggers', 'owner', 'Market & audience research — problems ranked, segments, JTBD, awareness levels, pains, desires, objections, triggers', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 2 — Competitors
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_2', 'Competitors', 2, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, 'offers, prices, messaging, weaknesses, gaps, with source links', 'owner', 'Competitors — offers, prices, messaging, weaknesses, gaps, with source links', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 3 — Pricing & offer
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_3', 'Pricing & offer', 3, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, 'scenarios, bundles, guarantees, profitability', 'owner', 'Pricing & offer — scenarios, bundles, guarantees, profitability', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 4 — Brand strategy, positioning (3 scored routes), messaging, voice
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_4', 'Brand strategy, positioning (3 scored routes), messaging, voice', 4, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, null, 'owner', 'Brand strategy, positioning (3 scored routes), messaging, voice — ', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 5 — Communication strategy per journey stage
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_5', 'Communication strategy per journey stage', 5, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, null, 'owner', 'Communication strategy per journey stage — ', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 6 — Content strategy and 30-day calendar
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_6', 'Content strategy and 30-day calendar', 6, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, null, 'owner', 'Content strategy and 30-day calendar — ', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 7 — Creative strategy
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_7', 'Creative strategy', 7, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, 'angles, hooks, creative matrix, briefs, testing plan', 'owner', 'Creative strategy — angles, hooks, creative matrix, briefs, testing plan', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 8 — Ad copies (Meta, TikTok, Snapchat, Google), video scripts, social content
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_8', 'Ad copies (Meta, TikTok, Snapchat, Google), video scripts, social content', 8, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, null, 'owner', 'Ad copies (Meta, TikTok, Snapchat, Google), video scripts, social content — ', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 9 — Media buying plan
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_9', 'Media buying plan', 9, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, 'campaign structure, audiences, budget, tracking, kill/iterate/scale rules', 'owner', 'Media buying plan — campaign structure, audiences, budget, tracking, kill/iterate/scale rules', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 10 — Landing page, WhatsApp/email sequences, sales and COD confirmation scripts
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_10', 'Landing page, WhatsApp/email sequences, sales and COD confirmation scripts', 10, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, null, 'owner', 'Landing page, WhatsApp/email sequences, sales and COD confirmation scripts — ', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 11 — QA critic
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_11', 'QA critic', 11, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, 'score out of 10, below 8 is revised (max 2 rounds), then flagged for me', 'owner', 'QA critic — score out of 10, below 8 is revised (max 2 rounds), then flagged for me', true)
  on conflict (agent_definition_id, version) do nothing;

  -- 12 — Optimizer
  insert into agent_definitions (workspace_id, organization_id, key, name, order_no, is_builtin)
  values (v_ws, v_org, 'stage_12', 'Optimizer', 12, true)
  on conflict (workspace_id, key) do update set name = excluded.name, order_no = excluded.order_no
  returning id into v_def;
  insert into agent_versions (workspace_id, organization_id, agent_definition_id, version, mission, owner, source_text, is_active)
  values (v_ws, v_org, v_def, 1, 'reads results, diagnoses, decides, proposes next test, updates Brand Brain', 'owner', 'Optimizer — reads results, diagnoses, decides, proposes next test, updates Brand Brain', true)
  on conflict (agent_definition_id, version) do nothing;

end $$;
