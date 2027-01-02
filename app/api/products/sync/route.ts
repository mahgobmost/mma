// Keeping a product's money facts true: the store page is read again, and every landing built from
// that product is re-rendered with the same words and the same options. A page whose store cannot be
// read is marked stale, never quietly left showing an old price.
import { NextResponse } from "next/server";
import { liveRows } from "@/lib/api/live-rows";
import { shownPrice } from "@/lib/store/money";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { renderLanding, type RenderOptions } from "../../../../lib/landing/render-options";
import type { LandingCopy, ProductFacts } from "../../../../lib/landing/product";
import { nextPriceAttempt, parseStorePage, readStorePage } from "../../../../lib/store/price";
import { batchWindow, worstCaseSubrequests } from "../../../../lib/store/batch";
import { bankFromSlots } from "../../../../lib/landing/copy";
import { catalogMatch } from "@/lib/landing/catalog-match";
import { RENDER_VERSION } from "@/lib/landing/render-version";
import { syncBodyPatch, type SyncBody } from "@/lib/landing/sync-body";
import { priceToWrite } from "@/lib/store/price-source";
import { humanError } from "@/lib/ui/error-text";
import { callerOf } from "@/lib/api/workspace-guard";
import { resolveReportWorkspace } from "@/lib/api/report-workspace";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

/** Bumped whenever this route changes: the response says which code answered, so a deploy that did
 * not reach the route cannot pass for a fixed bug. */
const SYNC_CODE = "sync-6";

type PriceState = { storeUrl?: string; priceCheckedAt?: string; priceStale?: boolean; priceFailures?: number; priceFailedAt?: string };
type Body = { facts?: ProductFacts & PriceState; slots?: LandingCopy; options?: Partial<RenderOptions> };

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", route: SYNC_CODE }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/products/sync");
  if (blocked) return blocked;
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول.", route: SYNC_CODE }, { status: 401 });

  // A whole-catalogue run dies at the free Worker's subrequest ceiling and the last pages lose their
  // write without a word. So one call is a window, and the caller walks the windows.
  const asked = (await request.json().catch(() => ({}))) as { offset?: number; limit?: number };

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Ids only. Reading every page's stored HTML back in one answer is what took this route over the
  // free Worker's CPU limit — it answered 503 before it read a single store page. The window's rows
  // are fetched after the window is known.
  // صفحة واحدة من متجر واحد: الراوت ده بيحدّث أسعار ويوقف صفحات، وكان بيقرا صفحات **كل** المساحات اللي
  // المتصل عضو فيها (٣٠٠ صف) — فمحرر في متجرين كان بيزامن أسعار متجر تاني معاه.
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked: new URL(request.url).searchParams.get("workspace"),
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return NextResponse.json({ ok: false, code: resolved.code, message: resolved.message, route: SYNC_CODE }, { status: resolved.status });
  // «زامن الصفحة دي» بيسمّي صفحة، والصفحة هي مصدر متجرها — بشرط إن المتصل محرر فيه.
  let workspaceId = resolved.id;
  const askedPage = new URL(request.url).searchParams.get("sourceId") ?? "";
  if (askedPage) {
    const owner = await sb.from("landing_pages").select("workspace_id").eq("id", askedPage).maybeSingle();
    const pageWorkspace = String((owner.data as { workspace_id?: string } | null)?.workspace_id ?? "");
    if (pageWorkspace && pageWorkspace !== workspaceId) {
      if (!(guard.caller.editorWorkspaceIds ?? []).includes(pageWorkspace)) {
        return NextResponse.json({ ok: false, code: "page_forbidden", message: "الصفحة دي مش في متجر من متاجرك.", route: SYNC_CODE }, { status: 403 });
      }
      workspaceId = pageWorkspace;
    }
  }

  const list = await sb.from("landing_pages").select("id").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(300);
  if (list.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(list.error, "مقدرناش نكمّل الطلب — جرّب تاني."), route: SYNC_CODE }, { status: 400 });

  // `catalog` is what happened to the shop's own row: a price written only into the page leaves the
  // same product at two prices, so every repriced page says whether the catalogue followed it.
  const report: Array<{ id: string; status: string; from?: number; to?: number; failures?: number; message?: string; catalog?: string; displayed?: number | null }> = [];
  const counts: Record<string, number> = { updated: 0, unchanged: 0, stale: 0, unreadable: 0, manual: 0, write_failed: 0, skipped: 0, missing: 0 };
  const allIds = ((list.data ?? []) as Array<{ id: string }>).map((row) => row.id);
  const window = batchWindow(allIds.length, asked.offset ?? 0, asked.limit ?? 0);
  const windowIds = allIds.slice(window.offset, window.offset + window.count);
  const bodies = windowIds.length
    ? await sb.from("landing_pages").select("id,body,workspace_id").in("id", windowIds)
    : { data: [], error: null };
  if (bodies.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(bodies.error, "مقدرناش نكمّل الطلب — جرّب تاني."), route: SYNC_CODE }, { status: 400 });
  const byId = new Map(((bodies.data ?? []) as Array<{ id: string; body: Body; workspace_id: string }>).map((row) => [row.id, row]));
  // Read the row again immediately before writing it. The body this loop carries was read before a walk
  // that fetches each shop's page over the network; a republish in between would be undone by writing the
  // older copy back — which is exactly what the audit log showed, 55 KB → 110 KB → 55 KB on every press.
  const freshBody = async (id: string): Promise<SyncBody | null> => {
    const read = await sb.from("landing_pages").select("body").eq("id", id).maybeSingle();
    if (read.error || !read.data) return null;
    return ((read.data as { body?: SyncBody | null }).body ?? {}) as SyncBody;
  };
  const stamp = () => new Date().toISOString();
  // Every id the window asked for is accounted for, in the report, by name. A page that came back
  // without a source, or did not come back at all, used to be filtered out before the loop: the run
  // then reported fewer pages than it walked, said "done", and left that page's old price in place
  // with nobody the wiser.
  for (const id of windowIds) {
    const row = byId.get(id);
    if (!row) {
      report.push({ id, status: "missing", message: "الصفحة مش موجودة وقت المزامنة" });
      continue;
    }
    const body = row.body;
    const facts = body?.facts;
    const slots = body?.slots;
    if (!body || !facts || !slots) {
      report.push({ id, status: "skipped", message: "الصفحة مفيهاش مصدر (facts/slots)" });
      continue;
    }
    const storeUrl = facts.storeUrl;
    // A page with no store URL is not a failure and not "checked": its price is the merchant's own
    // typed number. It is reported as manual so it is never silently skipped.
    if (!storeUrl) {
      report.push({ id: row.id, status: "manual", to: facts.price });
      continue;
    }
    const html = await readStorePage(storeUrl);

    // The stock the page's quantity field is capped by. It is read from `store_products` — the same row
    // `/api/store/order` takes down — so the page cannot offer more than the shop can send. Matching is
    // exact and never a guess: the product's own URL first, then an exact name. No match means the
    // product is not tracked, and an untracked product keeps an open field instead of being locked.
    let stock: number | null = null;
    {
      const byUrl = await liveRows(
        () =>
          sb
            .from("store_products")
            .select("stock,product_url")
            .eq("workspace_id", row.workspace_id)
            .eq("product_url", storeUrl)
            .is("deleted_at", null)
            .limit(1)
            .maybeSingle(),
        () =>
          sb
            .from("store_products")
            .select("stock,product_url")
            .eq("workspace_id", row.workspace_id)
            .eq("product_url", storeUrl)
            .limit(1)
            .maybeSingle(),
      );
      let found = byUrl.data as { stock?: number | null } | null;
      if (!found && facts.name) {
        const byName = await liveRows(
          () =>
            sb
              .from("store_products")
              .select("stock,name")
              .eq("workspace_id", row.workspace_id)
              .ilike("name", String(facts.name).trim())
              .is("deleted_at", null)
              .limit(2),
          () =>
            sb
              .from("store_products")
              .select("stock,name")
              .eq("workspace_id", row.workspace_id)
              .ilike("name", String(facts.name).trim())
              .limit(2),
        );
        const rows = (byName.data ?? []) as Array<{ stock?: number | null }>;
        // Two products with the same name is not a match — it is a question this route must not answer.
        found = rows.length === 1 ? rows[0]! : null;
      }
      const value = found?.stock;
      stock = typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : null;
    }
    if (html === null) {
      // One bad run is not a stale price; three in a row is, and then the merchant is told.
      const state = nextPriceAttempt(facts, false, new Date().toISOString());
      // A write that fails silently is how a merchant ends up trusting an old price: the run says
      // "stale" and the row never changes. The result is read, and the message is carried out.
      const fresh = await freshBody(row.id);
      if (!fresh) {
        report.push({ id: row.id, status: "write_failed", message: "الصفحة اتغيّرت وقت المزامنة" });
        continue;
      }
      const write = await sb
        .from("landing_pages")
        .update({ body: syncBodyPatch(fresh, { ...facts, ...state }, null, RENDER_VERSION, stamp()) })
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
    // The catalogue is asked first, before anything is written: the page is only allowed to print a price
    // the catalogue carries. A name is not an identity, so this matches exactly one row or not at all.
    const named = await liveRows(
      () =>
        sb
          .from("store_products")
          .select("id,name,sale_price,displayed_price")
          .eq("workspace_id", row.workspace_id)
          .eq("name", String(facts.name ?? ""))
          .is("deleted_at", null),
      () =>
        sb
          .from("store_products")
          .select("id,name,sale_price,displayed_price")
          .eq("workspace_id", row.workspace_id)
          .eq("name", String(facts.name ?? "")),
    );
    const match = named.error
      ? null
      : catalogMatch((named.data ?? []) as Array<{ id: string; sale_price?: number | null; displayed_price?: number | null }>);
    const decision = priceToWrite(facts.price, live.price, match ? match.kind : "many");
    const catalogNote = decision.blocked ? (match && match.kind === "none" ? "no_product" : "ambiguous") : undefined;
    const changed = decision.price !== undefined && decision.price !== facts.price;
    const nextFacts: ProductFacts & PriceState = {
      ...facts,
      price: decision.price ?? facts.price,
      wasPrice: live.wasPrice ?? facts.wasPrice,
      rating: live.rating === undefined ? facts.rating ?? null : live.rating,
      stock,
      ...nextPriceAttempt(facts, true, new Date().toISOString()),
    };

    if (!changed) {
      const fresh = await freshBody(row.id);
      if (!fresh) {
        report.push({ id: row.id, status: "write_failed", message: "الصفحة اتغيّرت وقت المزامنة" });
        continue;
      }
      const write = await sb.from("landing_pages").update({ body: syncBodyPatch(fresh, nextFacts, null, RENDER_VERSION, stamp()) }).eq("id", row.id).select("id");
      report.push(
        write.error || (write.data ?? []).length === 0
          ? { id: row.id, status: "write_failed", message: write.error?.message ?? "no row updated" }
          : { id: row.id, status: "unchanged", to: nextFacts.price, ...(catalogNote ? { catalog: catalogNote } : {}) },
      );
      continue;
    }

    const { html: page } = renderLanding(nextFacts, slots, bankFromSlots(slots, nextFacts), body.options ?? {});
    const fresh = await freshBody(row.id);
    if (!fresh) {
      report.push({ id: row.id, status: "write_failed", message: "الصفحة اتغيّرت وقت المزامنة" });
      continue;
    }
    // The re-render is stamped with the version it was rendered with, and the page it replaces is kept:
    // a price sync is not allowed to leave a published page older than the template that built it.
    const patch = await sb
      .from("landing_pages")
      .update({ body: syncBodyPatch(fresh, nextFacts, page, RENDER_VERSION, stamp()), headline: (slots.headline || "").slice(0, 300) })
      .eq("id", row.id)
      .select("id");
    if (patch.error || (patch.data ?? []).length === 0) {
      report.push({ id: row.id, status: "write_failed", message: patch.error?.message ?? "no row updated" });
      continue;
    }
    // The page is not the catalogue. The catalogue write happens here, and the page was only given the
    // price after the catalogue could back it: a page priced 749 over a catalogue row of 699 is the
    // product screen and the order form disagreeing about the same product.
    if (catalogNote) {
      report.push({ id: row.id, status: "updated", from: facts.price, to: nextFacts.price, catalog: catalogNote });
      continue;
    }
    // `match` is "one" whenever `catalogNote` is undefined, so the row is here.
    const target = match && match.kind === "one" ? match.row : null;
    if (!target) {
      report.push({ id: row.id, status: "updated", from: facts.price, to: nextFacts.price, catalog: "ambiguous" });
      continue;
    }
    // `price` is the list price; the shop prints and charges `displayed_price`. Writing only `price` moved
    // a number nobody reads: the sync said «اتظبط» and the customer paid the old price. Both are written,
    // and a sale that is still cheaper than the new price stays the number the shop sells at.
    const nextDisplayed = shownPrice({
      price: nextFacts.price ?? null,
      sale_price: target.sale_price ?? null,
      displayed_price: null,
    });
    const repriced = await sb
      .from("store_products")
      .update({ price: nextFacts.price, displayed_price: nextDisplayed })
      .eq("id", target.id)
      .select("id,price,displayed_price");
    const wrote = (repriced.data ?? []) as Array<{ price?: number | string | null; displayed_price?: number | string | null }>;
    const landed = wrote.length > 0 && Number(wrote[0]?.displayed_price) === Number(nextDisplayed);
    report.push({
      id: row.id,
      status: "updated",
      from: facts.price,
      to: nextFacts.price,
      displayed: nextDisplayed,
      catalog: repriced.error ? "write_failed" : landed ? "priced" : "refused",
    });
  }

  for (const item of report) counts[item.status] = (counts[item.status] ?? 0) + 1;
  const failed = report.filter((item) => item.status === "write_failed");
  // A window that says "done" while it covered fewer pages than the catalogue has is the one thing
  // this route must never do quietly: it is how an old price stays on a page nobody looks at.
  const short = window.done && window.offset + window.count < allIds.length;
  if (short) {
    return NextResponse.json(
      { ok: false, code: "walk_short", route: SYNC_CODE, total: allIds.length, covered: window.offset + window.count, difference: allIds.length - (window.offset + window.count), counts, report },
      { status: 409 },
    );
  }
  return NextResponse.json({
    ok: true,
    code: SYNC_CODE,
    offset: window.offset,
    limit: window.limit,
    total: allIds.length,
    // What this window covered, and what it came back with. `checked` used to be the number of report
    // rows, which is a different question: a page the walk touched but could not classify disappeared
    // from the count while the cursor moved past it.
    checked: window.count,
    reported: report.length,
    covered: window.offset + window.count,
    difference: allIds.length - (window.offset + window.count),
    done: window.done && window.offset + window.count >= allIds.length,
    nextOffset: window.nextOffset,
    // What this window was allowed to spend, and what it actually spent, so the ceiling is a number
    // and not a hope.
    budget: { subrequests: worstCaseSubrequests(window.count) },
    failed: failed.length,
    counts,
    report,
  });
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", route: SYNC_CODE }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/products/sync");
  if (blocked) return blocked;
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول.", route: SYNC_CODE }, { status: 401 });
  const sourceId = new URL(request.url).searchParams.get("sourceId") ?? "";
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const read = await sb.from("landing_pages").select("body").eq("id", sourceId).maybeSingle();
  // A failed read is not a missing page: 404 says "this source does not exist", and a database error
  // must not be dressed up as that.
  if (read.error) return NextResponse.json({ ok: false, code: "page_read_failed", message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 500 });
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
    // صفر-مقصود: عدّاد أسعار فشلت قرايتها (عدد)، مش مبلغ.
    priceFailures: facts.priceFailures ?? 0,
  });
}
