// Re-checking stored copies against the current rules.
//
// The guard is code, and code gets fixed: the first hundred copies were checked before the
// guard learned to read Arabic-Indic digits, so their stored verdicts were not trustworthy.
// This route re-runs the guard over what is stored and reports the numbers it finds now.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { consistency, guardCopy } from "../../../../lib/copy/guard";
import { batchWindow, worstCaseSubrequests } from "../../../../lib/store/batch";
import { authorized } from "../../../../lib/gateway/cron-auth";
import { serviceKey } from "../../../../lib/exports/store";

/** Says which code answered, so a stale deploy cannot pass for a fix. */
const AUDIT_CODE = "audit-3";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const cron = authorized(auth, process.env.CRON_SECRET);

  let body: { projectId?: string; purge?: boolean; offset?: number; limit?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }

  let sb;
  if (cron.ok) {
    // The scheduled caller: it has no cookie and no session, so the project comes from the row the
    // screens write (`organization_settings.active_project_id`). No project recorded means nothing to
    // audit — said plainly, not answered with a false "ok".
    const key = serviceKey();
    if (!key.ok) return NextResponse.json({ ok: false, code: "service_key_missing", message: key.reason }, { status: 500 });
    sb = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });
  } else {
    const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
    if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
  }

  let projectId = String(body.projectId ?? "").trim();
  if (!projectId && cron.ok) {
    const active = await sb
      .from("organization_settings")
      .select("active_project_id")
      .not("active_project_id", "is", null)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (active.error) return NextResponse.json({ ok: false, code: "active_project_read_failed", message: active.error.message, route: AUDIT_CODE }, { status: 400 });
    projectId = String((active.data as { active_project_id?: string } | null)?.active_project_id ?? "");
    if (!projectId) return NextResponse.json({ ok: false, code: "no_active_project", message: "مفيش مشروع مسجّل إنه النشط — التدقيق مالوش مشروع يشتغل عليه.", route: AUDIT_CODE }, { status: 409 });
  }
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });

  // Ids first: reading every stored copy back in one answer is what took this route over the
  // Worker's CPU limit before it checked a single row. The window's rows are read after the window
  // is known.
  const read = await sb.from("copy_drafts").select("id").eq("project_id", projectId).limit(500);
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: read.error.message, route: AUDIT_CODE }, { status: 400 });
  const allIds = ((read.data ?? []) as Array<{ id: string }>).map((row) => row.id);
  if (allIds.length === 0) return NextResponse.json({ ok: false, code: "no_copies", message: "مفيش كوبيز متخزنة.", route: AUDIT_CODE }, { status: 409 });

  // 274 stored copies, up to two writes each: the free Worker dies at 50 subrequests and the rest of
  // the catalogue is never re-checked while the route still answers "ok". So a call is a window.
  const window = batchWindow(allIds.length, body.offset ?? 0, body.limit ?? 0);
  const windowIds = allIds.slice(window.offset, window.offset + window.count);
  const sliceRead = windowIds.length
    ? await sb.from("copy_drafts").select("id,hook,body,cta,core_promise,violations").in("id", windowIds)
    : { data: [], error: null };
  if (sliceRead.error) return NextResponse.json({ ok: false, code: "read_failed", message: sliceRead.error.message, route: AUDIT_CODE }, { status: 400 });
  const slice = (sliceRead.data ?? []) as Array<{ id: string; hook: string; body: string; cta: string; core_promise: string | null; violations: string[] }>;

  const promiseRead = await sb.from("brand_brain_fields").select("value").eq("project_id", projectId).eq("section_key", "messaging").eq("field_key", "core_message").maybeSingle();
  // The promise is what every draft is measured against. Read failure would make it empty, and every
  // draft would then be audited against nothing — a verdict on a number nobody read.
  if (promiseRead.error) return NextResponse.json({ ok: false, code: "read_failed", message: promiseRead.error.message, route: AUDIT_CODE }, { status: 400 });
  const corePromise = typeof promiseRead.data?.value === "string" ? promiseRead.data.value : "";

  let changed = 0;
  const rechecked = slice.map((row) => {
    const guarded = guardCopy({ hook: row.hook, body: row.body, cta: row.cta, core_promise: row.core_promise ?? "" });
    if (JSON.stringify(guarded.violations) !== JSON.stringify(row.violations ?? [])) changed += 1;
    return { id: row.id, guarded };
  });

  let deleted = 0;
  for (const item of rechecked) {
    if (body.purge && item.guarded.violations.length > 0) {
      // A copy that still breaks a rule after the re-check is removed, not left on the page as a
      // number the owner has to explain.
      const removed = await sb.from("copy_drafts").delete().eq("id", item.id);
      if (!removed.error) deleted += 1;
      continue;
    }
    await sb.from("copy_drafts").update({ violations: item.guarded.violations }).eq("id", item.id);
  }

  const copies = rechecked.map((r) => r.guarded);
  const stats = consistency(copies, corePromise);
  const counts: Record<string, number> = {};
  for (const copy of copies) for (const v of copy.violations) {
    const key = v.split(":")[0]!.trim();
    counts[key] = (counts[key] ?? 0) + 1;
  }

  return NextResponse.json({
    ok: true,
    code: AUDIT_CODE,
    offset: window.offset,
    limit: window.limit,
    total: allIds.length,
    checked: copies.length,
    done: window.done,
    nextOffset: window.nextOffset,
    budget: { subrequests: worstCaseSubrequests(window.count) },
    changed,
    deleted,
    core_promise: corePromise,
    // These numbers describe this window, and `total` says how big the catalogue is, so a partial run
    // can never be read as a full one.
    consistency: stats,
    violations: counts,
    examples: copies.filter((c) => c.violations.length > 0).slice(0, 3),
  });
}
