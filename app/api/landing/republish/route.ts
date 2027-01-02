// Republishing: the same words and the same facts, rebuilt with the form the code has today.
//
// A published page keeps its own finished HTML, which is the point: a page a customer opens should
// not depend on the app being up. The cost is that a fix to the form never reaches a page that was
// published before it. This route walks the pages that exist and rebuilds each one from what it
// already stores (its slots and its facts), so the words stay and only the machinery moves.
import { callerOf } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { RENDER_VERSION } from "../../../../lib/landing/render-version";
import { republishVerdict } from "../../../../lib/landing/republish-verify";
import { renderLanding, type RenderOptions } from "../../../../lib/landing/render-options";
import { ORDER_PRESETS, type SectionKey } from "../../../../lib/landing/options";
import { applyActivity } from "../../../../lib/landing/activities";
import { batchWindow, worstCaseSubrequests } from "../../../../lib/store/batch";

/** Says which code answered, so a stale deploy cannot pass for a fix. */
const REPUBLISH_CODE = "republish-3";

/** A page is rendered here, not just copied: three renders fit the free Worker's CPU budget. */
const REPUBLISH_BATCH = 3;
import type { LandingCopy, ProductFacts } from "../../../../lib/landing/product";
import { rateMap, type ShippingRow } from "../../../../lib/orders/shipping";
import { bankFromSlots } from "../../../../lib/landing/copy";
import { withStoreImages } from "../../../../lib/landing/facts-images";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

type Backup = { html: string; options: Record<string, unknown> | null; at: string };
type StoredBody = { slots?: LandingCopy; facts?: ProductFacts; options?: Record<string, unknown>; html?: string; backup?: Backup | null };
type Skipped = { id: string; reason: string };

type Preview = {
  id: string;
  headline: string | null;
  has_current_form: boolean;
  gates_failed: string[] | null;
  content_same: boolean;
  bytes_before: number;
  bytes_after: number;
  has_backup: boolean;
};

// What the page says, with the scripts taken out. The form's script is the thing republishing is
// meant to change; if the rest of the markup matches, the page keeps its words and only the
// machinery moves. A mismatch means the page differs from what today's template produces, which is
// either a template change or a hand edit, and that is the owner's call, not this route's.
function wordsOf(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/\s+/g, " ").trim();
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const asked = (await request.json().catch(() => ({}))) as { ids?: string[]; preview?: boolean; restore?: boolean; offset?: number; limit?: number };
  // إعادة النشر بتكتب HTML على كل صفحة في الدفعة: بتمشي على المتاجر اللي المتصل محرر فيها وبس.
  // متجر مش من حقه = مش في الدفعة، مش «اتخطى بصمت» — العدّ في الرد بيقول كام صفحة اتعملت.
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const editable = guard.caller.editorWorkspaceIds ?? [];
  if (!editable.length) return NextResponse.json({ ok: false, code: "workspace_read_only", message: "مش من حقك تعدّل في أي متجر — تحتاج صلاحية تعديل." }, { status: 403 });
  const only = Array.isArray(asked.ids) ? asked.ids.filter((id) => typeof id === "string" && id) : [];
  // A preview answers the same questions and writes nothing, so the owner can see the list before
  // thirty live pages move.
  const previewOnly = asked.preview === true;
  // Going back: a republish keeps the page it replaced, so the change is a swap and not a loss.
  const restoring = asked.restore === true;

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Only the ids first. Pulling every page's stored HTML back in one answer is what put this route
  // over the Worker's CPU limit before it rendered a single page; the ids are cheap and the bodies
  // are read for the window alone.
  // Only pages that were published at least once. A draft has slots and facts but no html, and a
  // republish cannot rebuild what was never built — walking drafts made the button answer "ok" with
  // zero pages changed, which is the same as doing nothing while looking like it worked.
  const pages = only.length
    ? await sb.from("landing_pages").select("id").in("id", only).in("workspace_id", editable).limit(500)
    : await sb.from("landing_pages").select("id").in("workspace_id", editable).not("body->>html", "is", null).order("created_at", { ascending: true }).limit(500);
  if (pages.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(pages.error, "مقدرناش نكمّل الطلب — جرّب تاني."), route: REPUBLISH_CODE }, { status: 400 });

  const allIds = ((pages.data ?? []) as Array<{ id: string }>).map((row) => row.id);
  // A whole-catalogue republish is one write per page: at 500 rows the free Worker dies partway and
  // the pages after the cut keep their old HTML while the route still answers "ok". A call is a
  // window; the caller walks it.
  const window = batchWindow(allIds.length, asked.offset ?? 0, asked.limit ?? REPUBLISH_BATCH);
  const windowIds = allIds.slice(window.offset, window.offset + window.count);
  const bodies = windowIds.length
    ? await sb.from("landing_pages").select("id,workspace_id,body").in("id", windowIds)
    : { data: [], error: null };
  if (bodies.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(bodies.error, "مقدرناش نكمّل الطلب — جرّب تاني."), route: REPUBLISH_CODE }, { status: 400 });
  const rows = (bodies.data ?? []) as Array<{ id: string; workspace_id: string; body: StoredBody | null }>;
  const ratesByWorkspace = new Map<string, Record<string, number>>();
  const skipped: Skipped[] = [];
  const updated: string[] = [];
  // What a republish is for, and what it is not: a landing page's HTML is stored at publish time, so the
  // pixel ids, the currency and the copy inside it move only here. A store page (`/s/[slug]`) reads its
  // pixels on every request and needs no republish. Two paths, two rules — do not fix one by the other.
  const previews: Preview[] = [];

  for (const row of rows) {
    const stored = row.body ?? {};
    if (!stored.html) {
      // A store keeps no stored HTML by design: `/s/<slug>` builds it from this row on every request, and
      // its slug is what makes it live. «مسودة ماتنشرتش بعد» was the answer for a shop that is serving
      // customers — the merchant read it as «شغلي مش محفوظ». The two answers are different answers.
      const slug = String((stored as { slug?: unknown }).slug ?? "").trim();
      skipped.push({ id: row.id, reason: slug ? `store_is_live:/s/${slug}` : "not_published" });
      continue;
    }

    if (restoring) {
      if (!stored.backup?.html) { skipped.push({ id: row.id, reason: "no_backup" }); continue; }
      // Read back: a refused update answers with no rows and no error, and this loop counted the page as
      // restored while it still carried the version it was being restored from.
      const back = await sb
        .from("landing_pages")
        .update({ body: { ...stored, html: stored.backup.html, options: stored.backup.options ?? stored.options, backup: null, render_version: RENDER_VERSION } })
        .eq("id", row.id)
        // The row as it stands after the write, so the page is counted against what is stored, not against
        // the fact that the write was accepted.
        .select("id,body");
      if (back.error) { console.error(`republish: backup_write_failed: ${back.error.message}`, { page: row.id }); skipped.push({ id: row.id, reason: "write_failed" }); continue; }
      const restoredRow = ((back.data ?? []) as Array<{ id: string; body?: { html?: unknown; render_version?: unknown } | null }>)[0];
      if (!restoredRow) { skipped.push({ id: row.id, reason: "write_refused" }); continue; }
      const restored = republishVerdict(restoredRow.body, stored.backup.html, RENDER_VERSION);
      if (restored !== "ok") { skipped.push({ id: row.id, reason: `write_unverified:${restored}` }); continue; }
      updated.push(row.id);
      continue;
    }

    if (!stored.slots || !stored.facts) { skipped.push({ id: row.id, reason: "no_slots_or_facts" }); continue; }

    if (!ratesByWorkspace.has(row.workspace_id)) {
      const rates = await sb.from("shipping_rates").select("governorate,price").eq("workspace_id", row.workspace_id);
      ratesByWorkspace.set(row.workspace_id, rates.error ? {} : rateMap(rates.data as ShippingRow[] | null));
    }

    const options = applyActivity(String(stored.options?.activity ?? ""), { ...(stored.options ?? {}) }) as unknown as Partial<RenderOptions>;
    options.shipping = ratesByWorkspace.get(row.workspace_id) ?? {};
    if (!options.order) options.order = ORDER_PRESETS.classic!.order as SectionKey[];

    // Same reason as publishing: a brief written on an empty store would otherwise stay refused by
    // the صور gate for ever, however many times the page is rebuilt.
    const facts = await withStoreImages(sb as unknown as Parameters<typeof withStoreImages>[0], row.workspace_id, stored.facts);
    // A republish is a publish: the same question about live codes is asked, so a page whose last code
    // was switched off does not come back with a box the shop cannot honour.
    const liveCoupons = await sb
      .from("coupons")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", row.workspace_id)
      .eq("active", true);
    const { html, gates } = renderLanding(facts, stored.slots, bankFromSlots(stored.slots, facts), {
      ...options,
      hasActiveCoupon: liveCoupons.error ? undefined : (liveCoupons.count ?? 0) > 0,
    });
    const failed = gates.filter((gate) => !gate.ok);
    // A page that fails a gate is not rebuilt: publishing it would put a broken page in front of
    // customers under a link that already works.
    if (failed.length) {
      const reasons = failed.map((gate) => gate.gate);
      skipped.push({ id: row.id, reason: `gates_failed:${reasons.join(",")}` });
      if (previewOnly) previews.push({ id: row.id, headline: stored.slots.headline ?? null, has_current_form: stored.html.includes("bundlePrice"), gates_failed: reasons, content_same: false, bytes_before: stored.html.length, bytes_after: 0, has_backup: !!stored.backup });
      continue;
    }

    if (previewOnly) {
      previews.push({
        id: row.id,
        headline: stored.slots.headline ?? null,
        has_current_form: stored.html.includes("bundlePrice"),
        gates_failed: null,
        content_same: wordsOf(stored.html) === wordsOf(html),
        bytes_before: stored.html.length,
        bytes_after: html.length,
        has_backup: !!stored.backup,
      });
      continue;
    }

    // The page that was there is kept before it is replaced. Without it a republish is a one-way
    // door across thirty live links, and nobody agrees to that.
    const backup: Backup = stored.backup ?? { html: stored.html, options: stored.options ?? null, at: new Date().toISOString() };
    // The same read-back: a page counted as republished while it still serves the old HTML is exactly the
    // failure this route exists to end.
    const written = await sb
      .from("landing_pages")
      .update({ body: { ...stored, html, facts, options, backup, render_version: RENDER_VERSION } })
      .eq("id", row.id)
      // The row as it stands after the write: the stored HTML and the version are compared with what this
      // run built, because a row coming back proves the write was accepted, not that the page changed.
      .select("id,body");
    if (written.error) { console.error(`republish: write_failed: ${written.error.message}`, { page: row.id }); skipped.push({ id: row.id, reason: "write_failed" }); continue; }
    const writtenRow = ((written.data ?? []) as Array<{ id: string; body?: { html?: unknown; render_version?: unknown } | null }>)[0];
    if (!writtenRow) { skipped.push({ id: row.id, reason: "write_refused" }); continue; }
    const verdict = republishVerdict(writtenRow.body, html, RENDER_VERSION);
    if (verdict !== "ok") { skipped.push({ id: row.id, reason: `write_unverified:${verdict}` }); continue; }
    updated.push(row.id);
  }

  if (previewOnly) {
    const stale = previews.filter((page) => !page.has_current_form);
    return NextResponse.json({
      ok: true,
      code: REPUBLISH_CODE,
      preview: true,
      offset: window.offset,
      limit: window.limit,
      done: window.done,
      nextOffset: window.nextOffset,
      budget: { subrequests: worstCaseSubrequests(window.count) },
      catalogue: allIds.length,
      total: rows.length,
      stale: stale.length,
      form_only_change: stale.filter((page) => page.content_same).length,
      content_differs: stale.filter((page) => !page.content_same).length,
      gates_failed: stale.filter((page) => page.gates_failed !== null).length,
      pages: previews,
      skipped,
    });
  }

  // Every skip says, in the merchant's words, what happened to that page. The codes below are for the log;
  // the screen prints `skipped_text`, because a raw `not_published` on a screen is a sentence in no language.
  const skipText = (item: Skipped): string => {
    const [head, ...rest] = item.reason.split(":");
    const tail = rest.join(":").trim();
    if (head === "store_is_live") return `متجر شغال على ${tail} — مفيش صفحة مخزّنة تتعاد`;
    if (head === "not_published") return "مسودة ماتنشرتش بعد — إعادة النشر بتبني صفحة اتنشرت قبل كده، مش مسودة";
    if (head === "no_slots_or_facts") return "الصفحة ناقصة الكلام أو بيانات المنتج";
    if (head === "no_backup") return "مفيش نسخة قديمة ترجع لها";
    if (head === "write_refused") return "القاعدة رفضت التحديث — الصفحة زي ما هي";
    if (head === "write_failed") return "الكتابة فشلت — الصفحة زي ما هي، جرّب تاني";
    if (head === "write_unverified") return `التحديث ماتأكدش: ${tail}`;
    if (head === "gates_failed") return `بوابات النشر رفضت: ${tail}`;
    return "الصفحة اتخطّت";
  };

  // «أعد نشر» اللي بيرجّع ok وصفر صفحة اتنشرت هو زرار بيكدب: الشاشة بتفضل «١ بفورم قديم» واللينك
  // لسه 404، والمستخدم مش عارف ليه. لو فيه صفحات في النافذة ومحصلش تحديث، الرد فشل بسبب مسمّى.
  if (rows.length > 0 && updated.length === 0) {
    const reasons = [...new Set(skipped.map(skipText))].slice(0, 3);
    return NextResponse.json(
      {
        ok: false,
        code: "nothing_republished",
        route: REPUBLISH_CODE,
        catalogue: allIds.length,
        total: rows.length,
        updated: 0,
        skipped,
        skipped_text: skipped.map(skipText),
        message: `مفيش صفحة اتنشرت من ${rows.length}: ${reasons.join(" · ") || "الصفحات مش قابلة لإعادة النشر"}`,
      },
      { status: 409 },
    );
  }

  return NextResponse.json({
    ok: true,
    code: REPUBLISH_CODE,
    offset: window.offset,
    limit: window.limit,
    done: window.done,
    nextOffset: window.nextOffset,
    budget: { subrequests: worstCaseSubrequests(window.count) },
    catalogue: allIds.length,
    total: rows.length,
    updated: updated.length,
    updated_ids: updated,
    skipped,
    skipped_text: skipped.map(skipText),
  });
}
