// The campaign the owner can actually use: his product, his facts, read back from what was written.
//
// Nothing here is invented. The copies come from copy_drafts for this project, each with the
// combination it was written from (segment, angle, objection, shape, framework), so every line can
// say why it exists. The hooks are the distinct opening shapes, the angles are the ones that
// actually appear in the stock, and the landing block comes from the stored landing page.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import anglesData from "../../../lib/skills/data/angles.json";
import objectionsData from "../../../lib/skills/data/objections.json";
import segmentsData from "../../../lib/skills/data/segments.json";

// Only the three name lists are read here: importing the whole library would parse the hooks and
// the cliché blacklist on every request for nothing.
const ANGLES = (anglesData as { items: Array<{ id: string; name_ar: string }> }).items;
const OBJECTIONS = (objectionsData as { items: Array<{ id: string; objection_ar: string }> }).items;
const SEGMENTS = (segmentsData as { items: Array<{ id: string; name_ar: string }> }).items;

/** The ids stored with a copy are the library's, so the page can show the names a person reads. */
const nameOf = (kind: "angle" | "objection" | "segment", id: string | null): string | null => {
  if (!id) return null;
  if (kind === "angle") return ANGLES.find((a) => a.id === id)?.name_ar ?? id;
  if (kind === "objection") return OBJECTIONS.find((o) => o.id === id)?.objection_ar ?? id;
  return SEGMENTS.find((s) => s.id === id)?.name_ar ?? id;
};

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
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });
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
  if (copies.error) return NextResponse.json({ ok: false, code: "read_failed", message: copies.error.message }, { status: 400 });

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
    const angle = nameOf("angle", row.angle) ?? "عام";
    const entry = byAngle.get(angle) ?? { angle, segment: nameOf("segment", row.segment) ?? "—", objection: nameOf("objection", row.objection) ?? "—", count: 0, example: row.hook };
    entry.count += 1;
    byAngle.set(angle, entry);
  }
  const angles = Array.from(byAngle.values()).sort((a, b) => b.count - a.count).slice(0, 3);

  const landing = await sb
    .from("landing_pages")
    .select("id,content,created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const project = await sb.from("projects").select("product_name").eq("id", projectId).maybeSingle();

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
      angle: nameOf("angle", row.angle),
      objection: nameOf("objection", row.objection),
      segment: nameOf("segment", row.segment),
      awareness: row.awareness,
      framework: row.framework,
    })),
    hooks,
    angles,
    landing: landing.data ?? null,
  });
}

/** Why this copy exists, in the owner's words: the angle it takes and the objection it closes. */
function whyFor(row: Row): string {
  const parts = [
    row.angle ? `الزاوية: ${nameOf("angle", row.angle)}` : "",
    row.objection ? `بتقفل اعتراض: ${nameOf("objection", row.objection)}` : "",
    row.segment ? `للشريحة: ${nameOf("segment", row.segment)}` : "",
    row.awareness ? `مرحلة: ${row.awareness}` : "",
  ].filter(Boolean);
  return parts.join(" · ") || "مفيش تركيبة مسجلة";
}
