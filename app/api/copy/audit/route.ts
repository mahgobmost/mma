// Re-checking stored copies against the current rules.
//
// The guard is code, and code gets fixed: the first hundred copies were checked before the
// guard learned to read Arabic-Indic digits, so their stored verdicts were not trustworthy.
// This route re-runs the guard over what is stored and reports the numbers it finds now.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { consistency, guardCopy } from "../../../../lib/copy/guard";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let body: { projectId?: string; purge?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const projectId = String(body.projectId ?? "").trim();
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const read = await sb.from("copy_drafts").select("id,hook,body,cta,core_promise,violations").eq("project_id", projectId).limit(500);
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: read.error.message }, { status: 400 });
  const rows = (read.data ?? []) as Array<{ id: string; hook: string; body: string; cta: string; core_promise: string | null; violations: string[] }>;
  if (rows.length === 0) return NextResponse.json({ ok: false, code: "no_copies", message: "مفيش كوبيز متخزنة." }, { status: 409 });

  const promiseRead = await sb.from("brand_brain_fields").select("value").eq("project_id", projectId).eq("section_key", "messaging").eq("field_key", "core_message").maybeSingle();
  const corePromise = typeof promiseRead.data?.value === "string" ? promiseRead.data.value : "";

  let changed = 0;
  const rechecked = rows.map((row) => {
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

  return NextResponse.json({ ok: true, checked: copies.length, changed, deleted, core_promise: corePromise, consistency: stats, violations: counts, examples: copies.filter((c) => c.violations.length > 0).slice(0, 3) });
}
