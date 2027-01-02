// تقرير المخزون — الرصيد اللي عند التاجر دلوقتي، والحركة اللي حصلت في الفترة.
//
// حاجتين مختلفتين وبيتخلطوا: الرصيد (كام قطعة عندي الآن) والحركة (كام قطعة دخلت وخرجت في الفترة). الرصيد
// بيتقري من المنتجات والاختيارات، والحركة من `stock_movements`. الحساب في الخادم عشان الجداول بتقف عند
// ألف صف في النداء، والتقرير اللي بيتحسب على أول ألف حركة بيطلع رقم أقل من الحقيقة.
//
// «غير متتبَّع» مش صفر: منتج مالوش كمية مسجّلة بيتقال عليه كده وبيتستبعد من الإجماليات، بدل ما يتحسب صفر
// ويطلع الرقم أقل. وقيمة المخزون بتتحسب بالتكلفة، والصنف اللي مالوش تكلفة بيتعدّ في «ناقص» بدل ما يتسعّر
// بصفر.
import { NextResponse } from "next/server";
import { dayStart } from "../../../../lib/reports/day-window";
import { liveRows } from "@/lib/api/live-rows";
import { readAllRows } from "@/lib/inventory/read-all";
import { stockValue } from "@/lib/reports/missing-not-zero";
import { roundMoney } from "@/lib/money/round";
import { stockLevels } from "@/lib/inventory/levels";
import { movementReason } from "../../../../lib/inventory/reasons";
import { alertCoverage } from "../../../../lib/inventory/alerts";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { callerOf } from "../../../../lib/api/workspace-guard";
import { resolveReportWorkspace } from "../../../../lib/api/report-workspace";
import { activeWorkspaceId } from "../../../../lib/workspaces/active";

export const dynamic = "force-dynamic";

const PAGE = 500;
const MAX_PAGES = 40;
/** الصفحات اللي بتتقرا مع بعض. كل صفحة رحلة كاملة للقاعدة، والـWorker بيقطع الطلب بعد ثواني. */
const PARALLEL_PAGES = 4;
const MOVE_PAGE = 1000;
const MOVE_MAX_PAGES = 20;


import { costMap, costOf } from "../../../../lib/products/cost";
import { fail } from "@/lib/api/report-fail";

type Variant = { id: string; product_id: string; label: string; stock: number | null };
type Product = { id: string; name: string; stock: number | null; low_stock_at: number | null; active: boolean };
type Move = { variant_id: string | null; product_id?: string | null; delta: number; reason: string };

type Reason = { key: string; label: string; inQty: number; outQty: number; moves: number };
type ProductMove = { key: string; label: string; inQty: number; outQty: number };

/**
 * رفض بسبب قراية فشلت.
 *
 * نص القاعدة الإنجليزي (`column store_products.cost does not exist`) وصل شاشة تاجر في بانر أحمر — كلام
 * عن عمود مش موجود مش بيقول للتاجر حاجة، وبيبان كأنه هو اللي غلط. النص الخام بيروح للوج، والشاشة تقرا
 * جملة عربية، والكود بيفضل في الرد عشان اللي بيصلّح يلاقيه.
 */
/**
 * الصفحات **بموجة**: الصفحة الواحدة رحلة كاملة للقاعدة، و٤٠ صفحة بالتسلسل = ٤٠ رحلة — والـWorker
 * بيقطع الطلب بعد ثواني (المقاس: ١١.٥ ثانية). readAllRows بيبعت الموجة مع بعض ويحفظ ترتيب الصفحة.
 */
function waveReader<T>(read: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message?: string } | null }>) {
  return (from: number, to: number) =>
    Promise.resolve(read(from, to)).then((result) => ({
      data: result.data,
      error: result.error ? { message: result.error.message ?? "" } : null,
    }));
}

/** ساعة واحدة للطلب كله: كل مرحلة بتسجّل وقتها، عشان «١١.٧ ثانية» تبقى مراحل مش رقم واحد. */
function stopwatch() {
  const start = Date.now();
  const marks: Record<string, number> = {};
  return {
    mark(name: string) {
      marks[name] = Date.now() - start;
    },
    done() {
      return { ...marks, total: Date.now() - start };
    },
  };
}

function refused(code: string, error: { message?: string } | null, message: string) {
  if (typeof console !== "undefined") console.error(`[inventory report] ${code}`, error?.message ?? "");
  // النص الخام بيرجع في `detail` دايمًا: الكود لوحده مش تشخيص.
  return fail(400, code, message, error?.message ?? null);
}

/**
 * PostgREST بيرفض القوايم الطويلة في الفلتر: `.in()` بـ٧٠٠ معرّف (٢٥,٨٩٩ حرف) بيرجع
 * «Request headers too large»، و٥٠٠ معرّف (١٨,٤٩٩) بيعدي. الحد بينهم، فبنختار ٤٠٠ ونصغّر لو لزم.
 */
function headerTooLarge(message: string | null | undefined): boolean {
  return /headers? too large|uri too long|414/i.test(String(message ?? ""));
}


function addDays(at: Date, days: number): Date {
  const next = new Date(at.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function dayKey(at: Date): string {
  const month = String(at.getMonth() + 1).padStart(2, "0");
  const day = String(at.getDate()).padStart(2, "0");
  return `${at.getFullYear()}-${month}-${day}`;
}

function csvCell(value: string | number | null): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  const url = new URL(request.url);
  const from = dayStart(url.searchParams.get("from"));
  const toRaw = dayStart(url.searchParams.get("to"));
  if (!from || !toRaw) return fail(400, "missing_range", "التقرير محتاج تاريخ بداية وتاريخ نهاية.");
  const until = addDays(toRaw, 1);
  if (until <= from) return fail(400, "bad_range", "تاريخ النهاية قبل تاريخ البداية.");

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // One shop's shelf — and only a shop the caller belongs to.
  //
  // Every read below used to carry no workspace filter at all, so the report counted the products of every
  // shop the caller is a member of: a merchant with two stores saw one store's product next to another
  // store's in the same table, under the picker of her own shop. The id comes from the same resolver every
  // write uses, checked against the memberships that came back for this caller.
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked: url.searchParams.get("workspace"),
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return fail(resolved.status, resolved.code, resolved.message);
  const workspaceId = resolved.id;

  // A deleted product is not part of the catalogue the report values. Its stock is still on the shelf,
  // though, so it is counted on its own below rather than dropped in silence.
  const clock = stopwatch();
  const productsRead = await readAllRows<Product>(
    waveReader((from, to) =>
      liveRows(
        () =>
          sb
            .from("store_products")
            .select("id,name,stock,low_stock_at,active")
            .eq("workspace_id", workspaceId)
            .is("deleted_at", null)
            .order("name")
            .range(from, to),
        () =>
          sb
            .from("store_products")
            .select("id,name,stock,low_stock_at,active")
            .eq("workspace_id", workspaceId)
            .order("name")
            .range(from, to),
      ),
    ),
    PAGE,
    MAX_PAGES,
    PARALLEL_PAGES,
  );
  clock.mark("products");
  if (productsRead.error) return refused("products_read_failed", { message: productsRead.error }, "مقدرناش نقرا منتجات المتجر.");
  const products: Product[] = productsRead.rows;
  // Whether the catalogue stopped at the read ceiling. It matters for the export and nothing else: the
  // screen says «مش كاملة», but a file built on the same partial read said nothing at all.
  const productsCapped = !productsRead.complete;

  // What left the catalogue but is still counted on the shelf. A number the merchant cannot see is a
  // number she cannot act on: deleted products with stock are counted, with how many pieces they hold.
  // Windowed like every other read here — a free Worker dies on one answer that carries the whole shelf.
  // المقام: كام منتج في الكتالوج فعلًا. `productsCapped` بيقول «جزء» — والرقم ده بيقول «قد إيه»،
  // وقيمة الرف على جزء من الكتالوج من غير مقام بتبان كأنها قيمة الرف كله.
  const catalogueRead = await sb
    .from("store_products")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .is("deleted_at", null);
  const catalogueTotal = typeof catalogueRead.count === "number" ? catalogueRead.count : null;

  clock.mark("catalogueCount");
  const deletedWithStock = { products: 0, pieces: 0, capped: false };
  // سبب فشل قراءة الممسوح، لو فشلت — بيتقال في الرد بدل ما الرقم يبان كامل وهو مش كامل.
  let goneError: string | null = null;
  const goneRead = await readAllRows<{ stock: number | null }>(
    waveReader((from, to) =>
      liveRows(
        () =>
          sb
            .from("store_products")
            .select("id,stock")
            .eq("workspace_id", workspaceId)
            .not("deleted_at", "is", null)
            .order("name")
            .range(from, to),
        // No column yet means no deleted product to count — not a failed report.
        () => sb.from("store_products").select("id,stock").limit(0),
      ),
    ),
    PAGE,
    MAX_PAGES,
    PARALLEL_PAGES,
  );
  clock.mark("deleted");
  // فشل قراءة المنتجات الممسوحة معناه «مفيش قطع متشالة» في السكوت — وهو رقم مخزون. بيتقال مع الرد.
  if (goneRead.error) goneError = goneRead.error;
  // اللي رجع بيتحسب، والباقي بيتقال إنه مش مقروء — مش صفر.
  for (const row of goneRead.rows) {
    const count = typeof row.stock === "number" && row.stock > 0 ? row.stock : 0;
    if (!count) continue;
    deletedWithStock.products += 1;
    deletedWithStock.pieces += count;
  }
  if (!goneRead.error && !goneRead.complete) deletedWithStock.capped = true;

  // الخيارات بتتقرا **بالمنتج** مش بالمساحة: خيار قديم من غير `workspace_id` كان بيتشال من القراية،
  // فالمنتج اللي ليه خيار متتبَّع (رصيد ٤) كان بيتحسب «٠ قطعة» و«مفيش أصناف متتبَّعة» — والتقرير
  // يقول رقم غلط على شاشة فلوس. المنتج نفسه هو مصدر المساحة، زي الأوردر.
  clock.mark("deleted");
  const variants: Variant[] = [];
  const productIds = products.map((product) => product.id);
  // ٤٠٠ معرّف في النداء (≈١٤,٨٠٠ حرف) — تحت الحد المقيس بمسافة، وأقل رحلات من الـ١٠٠ القديمة.
  const CHUNK = 400;
  const MIN_CHUNK = 100;
  let chunkSize = CHUNK;
  for (let at = 0; at < productIds.length; ) {
    const slice = productIds.slice(at, at + chunkSize);
    if (slice.length === 0) break;
    const chunkRead = await readAllRows<Variant>(
      waveReader((from, to) =>
        sb
          .from("store_variants")
          .select("id,product_id,label,stock")
          .in("product_id", slice)
          .order("position")
          .range(from, to),
      ),
      PAGE,
      MAX_PAGES,
      PARALLEL_PAGES,
    );
    if (chunkRead.error) {
      // الحد المقيس: ٧٠٠ معرّف مرفوض و٥٠٠ بيعدي. بنصغّر الشريحة ونعيد **نفس** الشريحة مرة واحدة،
      // بدل ما الشاشة كلها تفشل بسبب حجم URL.
      if (headerTooLarge(chunkRead.error) && chunkSize > MIN_CHUNK) {
        chunkSize = MIN_CHUNK;
        continue;
      }
      return refused("variants_read_failed", { message: chunkRead.error }, "مقدرناش نقرا خيارات المنتجات.");
    }
    variants.push(...chunkRead.rows);
    at += slice.length;
  }

  clock.mark("variants");
  // A movement now names its product as well as its option, so a product with no options can move stock
  // too. The column may not exist yet on a database that has not run the latest migration: probe once and
  // read what is there, instead of failing the whole report on a missing column.
  const probe = await sb.from("stock_movements").select("product_id,variant_id").limit(1);
  const moveColumns = probe.error ? "variant_id,delta,reason" : "product_id,variant_id,delta,reason";

  clock.mark("variants");
  const movesRead = await readAllRows<Move>(
    waveReader((from_, to) =>
      sb
        .from("stock_movements")
        .select(moveColumns)
        .eq("workspace_id", workspaceId)
        .gte("created_at", from.toISOString())
        .lt("created_at", until.toISOString())
        .order("created_at", { ascending: true })
        .range(from_, to),
    ),
    MOVE_PAGE,
    MOVE_MAX_PAGES,
    PARALLEL_PAGES,
  );
  clock.mark("moves");
  if (movesRead.error) return refused("moves_read_failed", { message: movesRead.error }, "مقدرناش نقرا حركة المخزون.");
  const moves: Move[] = movesRead.rows;
  const capped = !movesRead.complete;

  const productOf = new Map(products.map((product) => [product.id, product]));
  const variantOf = new Map(variants.map((variant) => [variant.id, variant]));
  const optionsOf = new Map<string, Variant[]>();
  for (const variant of variants) {
    const list = optionsOf.get(variant.product_id) ?? [];
    list.push(variant);
    optionsOf.set(variant.product_id, list);
  }

  // The stock the desk would count if it walked the shelf now. Where that number lives — the options
  // when the product has options, the product's own counter otherwise — is decided in one place,
  // `lib/inventory/levels.ts`, because the inventory screen prints the same rule.
  // التكلفة الحقيقية بقت في `product_costs`، والعمود القديم هو الاحتياطي لحد ما النقل يخلص. القراية
  // المزدوجة هنا مرة واحدة لكل المساحة، مش لكل صنف.
  const costs = await costMap(sb as never, workspaceId);
  const shelf = new Map<
    string,
    { total: number | null; counted: number | null; uncounted: number; value: number | null; missingCost: boolean; threshold: number | null }
  >();
  for (const product of products) {
    const options = optionsOf.get(product.id) ?? [];
    const summary = stockLevels({ id: product.id, stock: product.stock }, options);
    let value: number | null = null;
    let missingCost = false;
    if (summary.counted !== null) {
      if (options.length) {
        // القيمة بتتحسب على الوحدات اللي ليها رصيد: الخيار اللي محدش عدّه مالوش قطع تتسعّر، وبيتقال
        // إنه ناقص عدّ بدل ما يتسعّر بصفر.
        value = 0;
        for (const option of options) {
          if (option.stock === null) continue;
          const cost = costOf(costs, { id: product.id, cost: null }, { id: option.id, cost: null });
          if (cost === null) {
            missingCost = true;
            value = null;
            break;
          }
          value += option.stock * Number(cost);
        }
      } else {
        const only = costOf(costs, { id: product.id, cost: null }, null);
        if (only === null) missingCost = true;
        else value = summary.counted * only;
      }
    }
    shelf.set(product.id, {
      total: summary.total,
      counted: summary.counted,
      uncounted: summary.uncounted,
      value,
      missingCost,
      // من غير حد = `null`، مش صفر: الصفر بيدخل في المقارنات كأنه حد مكتوب.
      threshold: product.low_stock_at,
    });
  }

  const reasons = new Map<string, Reason>();
  const byProduct = new Map<string, ProductMove>();
  for (const move of moves) {
    const reasonKey = move.reason || "adjust";
    const bucket = reasons.get(reasonKey) ?? { key: reasonKey, label: movementReason(reasonKey), inQty: 0, outQty: 0, moves: 0 };
    if (move.delta >= 0) bucket.inQty += move.delta;
    else bucket.outQty += -move.delta;
    bucket.moves += 1;
    reasons.set(reasonKey, bucket);

    // The unit that moved is the option when the movement names one — `fill_stock_movement_product` fills
    // `product_id` from `variant_id`, so a movement on an option carries both columns and reading the
    // product first files the option's pieces under the product. `unitKey` reads the option first, and the
    // product is only the unit when there is no option. The product row below is a roll-up of its units,
    // so each movement is counted once.
    const variant = move.variant_id ? variantOf.get(move.variant_id) : undefined;
    const productId = variant?.product_id ?? move.product_id ?? "";
    const name = productId ? productOf.get(productId)?.name ?? "منتج مش موجود" : "حركة مش مربوطة بصنف";
    const row = byProduct.get(productId) ?? { key: productId || "unknown", label: name, inQty: 0, outQty: 0 };
    if (move.delta >= 0) row.inQty += move.delta;
    else row.outQty += -move.delta;
    byProduct.set(productId, row);
  }

  // الرصيد اللي محدش عدّه مش صفر: الصف اللي `total` بتاعه `null` مابيدخلش قايمة «قرب يخلص» أصلًا،
  // والفلتر ده هو اللي بيضيّق النوع — فمفيش `?? 0` في الترتيب يحوّل مجهول لأصغر رقم.
  const lowStock = products
    .map((product) => {
      const row = shelf.get(product.id);
      return { key: product.id, label: product.name, total: row?.total ?? null, threshold: row?.threshold ?? null };
    })
    .filter(
      (row): row is { key: string; label: string; total: number; threshold: number } =>
        row.total !== null && row.threshold !== null && row.threshold > 0 && row.total <= row.threshold,
    )
    .sort((a, b) => a.total - b.total);

  const outOfStock = products
    .map((product) => ({ key: product.id, label: product.name, total: shelf.get(product.id)?.total ?? null }))
    .filter((row) => row.total === 0);

  // How much of the catalogue an alert can actually fire for. A product with no threshold is not
  // «safe», it is unwatched, and the report has to be able to say which one it is.
  const coverage = alertCoverage(
    products.map((product) => ({ total: shelf.get(product.id)?.total ?? null, threshold: shelf.get(product.id)?.threshold ?? null })),
  );

  const tracked = [...shelf.values()].filter((row) => row.total !== null);
  // «قطع في المخزون» مجموع اللي اتعدّ فعلًا. المنتج اللي فيه خيار محدش عدّه بيضيف قطعه المعدودة،
  // و«ناقص عدّ» بيتقال جنبه — بدل ما الرقم كله يبقى صفر أو يتقال إنه كامل.
  const countedRows = [...shelf.values()].filter((row) => row.counted !== null);
  const pieces = countedRows.reduce((sum, row) => sum + (row.counted ?? 0), 0);
  const partial = [...shelf.values()].filter((row) => row.counted !== null && row.total === null).length;
  const uncountedOptions = [...shelf.values()].reduce((sum, row) => sum + row.uncounted, 0);
  // The value is summed over the rows that have a cost, and the report says how much of the shelf it had
  // to leave out. A product with no cost counted as zero is a smaller total that reads as the catalogue.
  // القيمة بتتجمع على اللي **اتعدّ** مش على اللي اتعدّ بالكامل: منتج فيه خيار محدش عدّه لسه له قطع
  // معدودة بتتسعّر. `tracked` (المعدود بالكامل) كانت بتشيله، فالقيمة تطلع `null` على رف فيه ٤ قطع
  // بتكلفة معروفة — نفس غلط «٠ قطعة» بس على شاشة الفلوس.
  const stock = stockValue(countedRows.map((row) => ({ value: row.value, missingCost: row.missingCost, total: row.counted })));
  const value = stock.value;
  const missingCost = countedRows.filter((row) => row.missingCost).length;
  const missingCostPieces = stock.missingPieces;

  if (url.searchParams.get("format") === "csv") {
    // A file with part of the catalogue and no note on it is a merchant deciding on half the shelf while
    // believing it is all of it. The export refuses instead: the message names the reason and the fix.
    if (productsCapped) {
      return fail(
        413,
        "report_too_large",
        "الكتالوج أكبر من اللي نقدر نصدّره في ملف واحد دلوقتي — صدّر مجموعة أصغر، أو قسّم المنتجات على أكتر من متجر.",
      );
    }
    const header = ["المنتج", "الاختيار", "الكمية", "التكلفة", "قيمة المخزون", "حد التنبيه"];
    const lines = [header.join(",")];
    for (const product of products) {
      const options = optionsOf.get(product.id) ?? [];
      const row = shelf.get(product.id);
      if (!options.length) {
        lines.push(
          // صفر-مقصود: عمود التصدير بيسيب الخانة فاضية لو مفيش حد تنبيه — الصفر مش رقم بيتباع ولا بيتشترى.
          [product.name, "", row?.total ?? "", costOf(costs, { id: product.id, cost: null }, null) ?? "", row?.value ?? "", row?.threshold || ""]
            .map(csvCell)
            .join(","),
        );
        continue;
      }
      for (const option of options) {
        const cost = costOf(costs, { id: product.id, cost: null }, { id: option.id, cost: null });
        const optionValue = option.stock === null || cost === null ? "" : (option.stock * Number(cost)).toFixed(2);
        lines.push(
          [product.name, option.label, option.stock ?? "", cost ?? "", optionValue, row?.threshold || ""]
            .map(csvCell)
            .join(","),
        );
      }
    }
    return new NextResponse(`\uFEFF${lines.join("\n")}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="inventory-${dayKey(from)}.csv"`,
      },
    });
  }

  // على قد إيه من الداتا للدفاتر التانية: الخيارات والحركة. المنتجات مقامها فوق في `catalogue` —
  // مش بنعدّها تاني ولا بنعمل حقل موازي. `null` = العدّ فشل، وده «مش عارفين» مش صفر.
  const [variantCount, moveCount] = await Promise.all([
    sb.from("store_variants").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId),
    sb
      .from("stock_movements")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .gte("created_at", from.toISOString())
      .lt("created_at", until.toISOString()),
  ]);
  clock.mark("moves");
  const db = {
    variants: variantCount.error ? null : (variantCount.count ?? null),
    moves: moveCount.error ? null : (moveCount.count ?? null),
  };

  clock.mark("counts");
  return NextResponse.json({
    ok: true,
    // نفس شكل باقي التقارير: الأرقام دي لمين، ومنين جت المساحة (مطلوبة ولا افتراضية).
    workspace: { id: workspaceId, source: resolved.source },
    from: dayKey(from),
    to: dayKey(toRaw),
    capped,
    // الكتالوج: اللي اتقرا، والمقام، وهل القراية وقفت عند السقف.
    catalogue: { read: products.length, total: catalogueTotal, capped: productsCapped },
    // مقامات الدفاتر التانية (التغطية). المنتجات في `catalogue` فوق.
    db,
    // الزمن بيتصرف فين: كل مرحلة بالمللي ثانية، وعدد الموجات وأقصى صفحات في الهوا لكل قراية.
    // الرقم ده هو اللي بيقول إذا كانت الموجة شغالة فعلًا في الـruntime ولا بتتحول لتسلسل.
    timing: clock.done(),
    reads: {
      products: { rows: productsRead.rows.length, waves: productsRead.waves, maxInFlight: productsRead.maxInFlight, ms: productsRead.ms },
      deleted: { rows: goneRead.rows.length, waves: goneRead.waves, maxInFlight: goneRead.maxInFlight, ms: goneRead.ms },
      moves: { rows: movesRead.rows.length, waves: movesRead.waves, maxInFlight: movesRead.maxInFlight, ms: movesRead.ms },
    },
    totals: {
      products: products.length,
      // الخيارات اللي اتقرت فعلًا — التغطية بتقارن ده بـ`db.variants`. «متتبَّع» رقم تاني له معنى تاني.
      variants: variants.length,
      tracked: tracked.length,
      untracked: products.length - tracked.length,
      pieces,
      // منتجات فيها خيار/رصيد محدش عدّه: قطعها المعدودة داخلة في `pieces`، والباقي مش معروف.
      partial,
      uncountedOptions,
      value,
      missingCost,
      // How much of the shelf the value covers, in pieces: the merchant can see whether the number is the
      // catalogue or a part of it.
      valuedProducts: stock.valued,
      missingCostPieces,
      low: lowStock.length,
      out: outOfStock.length,
      // The two numbers that make an empty «قرب يخلص» list honest: how many products an alert watches,
      // and how many it cannot fire for at all.
      watched: coverage.watched,
      noThreshold: coverage.noThreshold,
      // Products deleted from the catalogue that still hold stock: not valued here, and not hidden either.
      deletedWithStock: deletedWithStock.products,
      deletedPieces: deletedWithStock.pieces,
      deletedCapped: deletedWithStock.capped,
      // «مفيش قطع متشالة» و«مقدرناش نقرا الممسوح» مش نفس الرقم، والفرق بيتقال.
      deletedError: goneError,
      moves: moves.length,
    },
    // `?debug=1` يقول الأرقام الخام اللي الحساب بني عليها: أي مساحة اتقرت، وكام منتج وكام خيار
    // وصلوا فعلًا. من غيرها الشاشة بتقول «٠» ومش بتقول ليه، واللي بيصلّح بيفضل يخمّن.
    ...(url.searchParams.get("debug") === "1"
      ? {
          debug: {
            workspaceId,
            workspaceSource: resolved.source,
            products: products.length,
            variants: variants.length,
            optionsByProduct: [...optionsOf.entries()].slice(0, 5).map(([id, list]) => ({ productId: id, options: list.length, stock: list.map((option) => option.stock) })),
            untracked: [...shelf.entries()].filter(([, row]) => row.total === null).slice(0, 5).map(([id, row]) => ({ productId: id, total: row.total, options: (optionsOf.get(id) ?? []).length })),
            costRows: costs.size,
            costProbe: await (async () => {
              const read = await sb.from("product_costs").select("product_id,variant_id,cost").limit(3);
              return { error: read.error?.message ?? null, rows: (read.data ?? []).length, sample: read.data ?? [] };
            })(),
            costKeys: [...costs.keys()].slice(0, 5),
          },
        }
      : {}),
    reasons: [...reasons.values()].sort((a, b) => b.moves - a.moves),
    byProduct: [...byProduct.values()]
      .sort((a, b) => b.outQty + b.inQty - (a.outQty + a.inQty))
      .slice(0, 20),
    lowStock: lowStock.slice(0, 30),
    outOfStock: outOfStock.slice(0, 30),
  });
}
