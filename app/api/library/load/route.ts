// What the library loader reports: how many templates and vocabulary values are in the database,
// and the shape distribution of what actually landed. The loading itself runs in the page, which
// decompresses the file and writes bounded batches — a 32 MB parse does not belong in a request.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const templates = await sb.from("hook_templates").select("id", { count: "exact", head: true });
  const vocab = await sb.from("vocab_values").select("id", { count: "exact", head: true });
  const shapes = await sb.from("hook_templates").select("shape").limit(60000);
  const counts: Record<string, number> = {};
  for (const row of (shapes.data ?? []) as Array<{ shape: string | null }>) {
    const key = row.shape ?? "unknown";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const boxes = await sb.from("vocab_values").select("box").limit(10000);
  const boxCounts: Record<string, number> = {};
  for (const row of (boxes.data ?? []) as Array<{ box: string }>) boxCounts[row.box] = (boxCounts[row.box] ?? 0) + 1;

  return NextResponse.json({
    ok: true,
    templates_in_db: templates.count ?? 0,
    vocab_in_db: vocab.count ?? 0,
    shapes: counts,
    boxes: boxCounts,
    errors: [templates.error?.message, vocab.error?.message, shapes.error?.message, boxes.error?.message].filter(Boolean),
  });
}
