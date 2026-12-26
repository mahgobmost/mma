// Republishing: the same words and the same facts, rebuilt with the form the code has today.
//
// A published page keeps its own finished HTML, which is the point: a page a customer opens should
// not depend on the app being up. The cost is that a fix to the form never reaches a page that was
// published before it. This route walks the pages that exist and rebuilds each one from what it
// already stores (its slots and its facts), so the words stay and only the machinery moves.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { renderLanding, type RenderOptions } from "../../../../lib/landing/render-options";
import { ORDER_PRESETS, type SectionKey } from "../../../../lib/landing/options";
import { applyActivity } from "../../../../lib/landing/activities";
import type { LandingCopy, ProductFacts } from "../../../../lib/landing/product";
import { rateMap, type ShippingRow } from "../../../../lib/orders/shipping";
import { bankFromSlots } from "../preview/route";

export const dynamic = "force-dynamic";

type StoredBody = { slots?: LandingCopy; facts?: ProductFacts; options?: Record<string, unknown>; html?: string };
type Skipped = { id: string; reason: string };

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  const asked = (await request.json().catch(() => ({}))) as { ids?: string[] };
  const only = Array.isArray(asked.ids) ? asked.ids.filter((id) => typeof id === "string" && id) : [];

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Every page the caller is allowed to read. Row-level security decides what "every" means here.
  const pages = only.length
    ? await sb.from("landing_pages").select("id,workspace_id,body").in("id", only).limit(500)
    : await sb.from("landing_pages").select("id,workspace_id,body").order("created_at", { ascending: true }).limit(500);
  if (pages.error) return NextResponse.json({ ok: false, code: "read_failed", message: pages.error.message }, { status: 400 });

  const rows = (pages.data ?? []) as Array<{ id: string; workspace_id: string; body: StoredBody | null }>;
  const ratesByWorkspace = new Map<string, Record<string, number>>();
  const skipped: Skipped[] = [];
  const updated: string[] = [];

  for (const row of rows) {
    const stored = row.body ?? {};
    if (!stored.html) { skipped.push({ id: row.id, reason: "not_published" }); continue; }
    if (!stored.slots || !stored.facts) { skipped.push({ id: row.id, reason: "no_slots_or_facts" }); continue; }

    if (!ratesByWorkspace.has(row.workspace_id)) {
      const rates = await sb.from("shipping_rates").select("governorate,price").eq("workspace_id", row.workspace_id);
      ratesByWorkspace.set(row.workspace_id, rates.error ? {} : rateMap(rates.data as ShippingRow[] | null));
    }

    const options = applyActivity(String(stored.options?.activity ?? ""), { ...(stored.options ?? {}) }) as unknown as Partial<RenderOptions>;
    options.shipping = ratesByWorkspace.get(row.workspace_id) ?? {};
    if (!options.order) options.order = ORDER_PRESETS.classic!.order as SectionKey[];

    const { html, gates } = renderLanding(stored.facts, stored.slots, bankFromSlots(stored.slots, stored.facts), options);
    const failed = gates.filter((gate) => !gate.ok);
    // A page that fails a gate is not rebuilt: publishing it would put a broken page in front of
    // customers under a link that already works.
    if (failed.length) { skipped.push({ id: row.id, reason: `gates_failed:${failed.map((gate) => gate.gate).join(",")}` }); continue; }

    const written = await sb.from("landing_pages").update({ body: { ...stored, html, options } }).eq("id", row.id);
    if (written.error) { skipped.push({ id: row.id, reason: `write_failed:${written.error.message}` }); continue; }
    updated.push(row.id);
  }

  return NextResponse.json({ ok: true, total: rows.length, updated: updated.length, updated_ids: updated, skipped });
}
