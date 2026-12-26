// Keeping a product's money facts true: the store page is read again, and every landing built from
// that product is re-rendered with the same words and the same options. A page whose store cannot be
// read is marked stale, never quietly left showing an old price.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { renderLanding, type RenderOptions } from "../../../../lib/landing/render-options";
import type { LandingCopy, ProductFacts } from "../../../../lib/landing/product";
import { nextPriceAttempt, parseStorePage, readStorePage } from "../../../../lib/store/price";
import { bankFromSlots } from "../../landing/preview/route";

export const dynamic = "force-dynamic";

/** Bumped whenever this route changes: the response says which code answered, so a deploy that did
 * not reach the route cannot pass for a fixed bug. */
const SYNC_CODE = "sync-3";

type PriceState = { storeUrl?: string; priceCheckedAt?: string; priceStale?: boolean; priceFailures?: number; priceFailedAt?: string };
type Body = { facts?: ProductFacts & PriceState; slots?: LandingCopy; options?: Partial<RenderOptions> };

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", route: SYNC_CODE }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", route: SYNC_CODE }, { status: 401 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const list = await sb.from("landing_pages").select("id,body").order("created_at", { ascending: false }).limit(100);
  if (list.error) return NextResponse.json({ ok: false, code: "read_failed", message: list.error.message }, { status: 400 });

  const report: Array<{ id: string; status: string; from?: number; to?: number; failures?: number; message?: string }> = [];
  const counts: Record<string, number> = { updated: 0, unchanged: 0, stale: 0, unreadable: 0, manual: 0, write_failed: 0 };
  for (const row of (list.data ?? []) as Array<{ id: string; body: Body }>) {
    const body = row.body ?? {};
    const storeUrl = body.facts?.storeUrl;
    if (!body.facts || !body.slots) continue;
    // A page with no store URL is not a failure and not "checked": its price is the merchant's own
    // typed number. It is reported as manual so it is never silently skipped.
    if (!storeUrl) {
      report.push({ id: row.id, status: "manual", to: body.facts.price });
      continue;
    }
    const html = await readStorePage(storeUrl);
    if (html === null) {
      // One bad run is not a stale price; three in a row is, and then the merchant is told.
      const state = nextPriceAttempt(body.facts, false, new Date().toISOString());
      // A write that fails silently is how a merchant ends up trusting an old price: the run says
      // "stale" and the row never changes. The result is read, and the message is carried out.
      const write = await sb
        .from("landing_pages")
        .update({ body: { ...body, facts: { ...body.facts, ...state } } })
        .eq("id", row.id)
        .select("id");
      if (write.error || (write.data ?? []).length === 0) {
        report.push({ id: row.id, status: "write_failed", message: write.error?.message ?? "no row updated" });
        continue;
      }
      report.push({ id: row.id, status: state.priceStale ? "stale" : "unreadable", failures: state.priceFailures });
      continue;
    }

    const live = parseStorePage(html);
    const facts = body.facts;
    const changed = live.price !== undefined && live.price !== facts.price;
    const nextFacts: ProductFacts & PriceState = {
      ...facts,
      price: live.price ?? facts.price,
      wasPrice: live.wasPrice ?? facts.wasPrice,
      rating: live.rating === undefined ? facts.rating ?? null : live.rating,
      ...nextPriceAttempt(facts, true, new Date().toISOString()),
    };

    if (!changed) {
      const write = await sb.from("landing_pages").update({ body: { ...body, facts: nextFacts } }).eq("id", row.id).select("id");
      report.push(
        write.error || (write.data ?? []).length === 0
          ? { id: row.id, status: "write_failed", message: write.error?.message ?? "no row updated" }
          : { id: row.id, status: "unchanged", to: nextFacts.price },
      );
      continue;
    }

    const { html: page } = renderLanding(nextFacts, body.slots, bankFromSlots(body.slots, nextFacts), body.options ?? {});
    const patch = await sb
      .from("landing_pages")
      .update({ body: { ...body, facts: nextFacts, html: page }, headline: (body.slots.headline || "").slice(0, 300) })
      .eq("id", row.id)
      .select("id");
    report.push(
      patch.error || (patch.data ?? []).length === 0
        ? { id: row.id, status: "write_failed", message: patch.error?.message ?? "no row updated" }
        : { id: row.id, status: "updated", from: facts.price, to: nextFacts.price },
    );
  }

  for (const item of report) counts[item.status] = (counts[item.status] ?? 0) + 1;
  return NextResponse.json({ ok: true, code: SYNC_CODE, checked: report.length, counts, report });
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", route: SYNC_CODE }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", route: SYNC_CODE }, { status: 401 });
  const sourceId = new URL(request.url).searchParams.get("sourceId") ?? "";
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const read = await sb.from("landing_pages").select("body").eq("id", sourceId).maybeSingle();
  const facts = (read.data as { body?: Body } | null)?.body?.facts;
  if (!facts) return NextResponse.json({ ok: false, code: "not_found" }, { status: 404 });
  return NextResponse.json({
    ok: true,
    code: SYNC_CODE,
    price: facts.price,
    wasPrice: facts.wasPrice,
    rating: facts.rating ?? null,
    storeUrl: facts.storeUrl ?? null,
    priceCheckedAt: facts.priceCheckedAt ?? null,
    priceStale: facts.priceStale === true,
    priceFailures: facts.priceFailures ?? 0,
  });
}
