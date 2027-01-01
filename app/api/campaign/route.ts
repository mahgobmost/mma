// The campaign the owner can actually use: his product, his facts, read back from what was written.
//
// Nothing here is invented. The copies come from copy_drafts for this project, each with the
// combination it was written from (segment, angle, objection, shape, framework), so every line can
// say why it exists. The hooks are the distinct opening shapes, the angles are the ones that
// actually appear in the stock, and the landing block comes from the stored landing page.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { callerOf } from "../../../lib/api/workspace-guard";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  hook: string;
  body: string;
  cta: string;
  angle: string | null;
  hook_type: string | null;
  framework: string | null;
  segment: string | null;
  awareness: string | null;
  objection: string | null;
  platform: string | null;
  combination: string | null;
  violations: string[] | null;
  created_at: string;
};

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get("projectId") ?? "";
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const copies = await sb
    .from("copy_drafts")
    .select("id,hook,body,cta,angle,hook_type,framework,segment,awareness,objection,platform,combination,violations,created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(600);
  if (copies.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(copies.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });

  const rows = ((copies.data ?? []) as Row[]).filter((r) => (r.violations ?? []).length === 0);

  // One copy per distinct combination, newest first, so the list is not the same idea repeated.
  const seen = new Set<string>();
  const unique: Row[] = [];
  for (const row of rows) {
    const key = row.combination ?? row.id;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }

  // Ten hooks, each from a different shape when the stock allows it.
  const byShape = new Map<string, Row>();
  for (const row of unique) {
    const shape = row.combination?.split("×").pop() ?? row.hook_type ?? "unknown";
    const shapeKey = row.hook_type ?? shape;
    if (!byShape.has(shapeKey)) byShape.set(shapeKey, row);
  }
  const hooks = Array.from(byShape.entries()).slice(0, 10).map(([shape, row]) => ({ shape, hook: row.hook, why: whyFor(row) }));

  // The angles that actually produced the stock, with the audience each was written for.
  const byAngle = new Map<string, { angle: string; segment: string; objection: string; count: number; example: string }>();
  for (const row of unique) {
    const angle = row.angle ?? "عام";
    const entry = byAngle.get(angle) ?? { angle, segment: row.segment ?? "—", objection: row.objection ?? "—", count: 0, example: row.hook };
    entry.count += 1;
    byAngle.set(angle, entry);
  }
  const angles = Array.from(byAngle.values()).sort((a, b) => b.count - a.count).slice(0, 3);

  const landing = await sb
    .from("landing_pages")
    .select("id,body,created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // المشروع لازم يكون في مساحة المتصل: `?projectId=` جاي من الريكوست، ومشروع مساحة تانية كان بيتقرا
  // ببرينه ومخرجاته والرد يقول «الحملة» من غير ما يذكر لمين.
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const project = await sb.from("projects").select("product_name,workspace_id").eq("id", projectId).maybeSingle();
  const projectRow = project.data as { product_name?: string | null; workspace_id?: string | null } | null;
  if (projectRow && !guard.caller.workspaceIds.includes(String(projectRow.workspace_id ?? ""))) {
    return NextResponse.json({ ok: false, code: "project_not_in_shop", message: "المشروع ده مش في مساحة عمل تابعة لحسابك." }, { status: 403 });
  }

  return NextResponse.json({
    ok: true,
    product: (project.data as { product_name: string | null } | null)?.product_name ?? "",
    stock: { clean_copies: rows.length, distinct_combinations: unique.length },
    copies: unique.slice(0, 20).map((row) => ({
      hook: row.hook,
      body: row.body,
      cta: row.cta,
      why: whyFor(row),
      shape: row.hook_type ?? null,
      angle: row.angle,
      objection: row.objection,
      segment: row.segment,
      awareness: row.awareness,
      framework: row.framework,
    })),
    hooks,
    angles,
    // `content` is what the screen reads and `body` is what the table has: the row is passed with both
    // names so the column fix does not become a second bug in the screen.
    landing: landing.data
      ? { ...(landing.data as { id: string; body: unknown; created_at: string }), content: (landing.data as { body: unknown }).body }
      : null,
  });
}

/** Why this copy exists, in the owner's words: the angle it takes and the objection it closes. */
function whyFor(row: Row): string {
  const parts = [
    row.angle ? `الزاوية: ${row.angle}` : "",
    row.objection ? `بتقفل اعتراض: ${row.objection}` : "",
    row.segment ? `للشريحة: ${row.segment}` : "",
    row.awareness ? `مرحلة: ${row.awareness}` : "",
  ].filter(Boolean);
  return parts.join(" · ") || "مفيش تركيبة مسجلة";
}
