// استيراد المنتجات من CSV على دفعات محسوبة: كل دفعة بتقول دخل كام وفاضل كام.
//
// الملف الكبير (100 ألف صف) هو المشكلة الحقيقية: طلب واحد بيخلص وقته أو بيوصل سقف الـsubrequests في
// الـWorker، وبيرجع 200 والصفوف الباقية ضاعت — تاجر فاكر إن عنده 100 ألف وعنده 34 ألف. فالراوت هنا
// **مابيستوردش ملف**: بياخد دفعة صفوف (2000 كحد أقصى)، بيفحصها بنفس قواعد المعاينة، بيكتبها، ويرجّع
// `imported / total / done / remaining`. الشاشة هي اللي بتلف على الدفعات، وبتوقف لما `remaining = 0`
// أو لما تحصل مشكلة — والرقم بيقول للحظة اللي وقفت فيها.
//
// الفحص والكتابة بالجلسة زي باقي كتابات المتجر: RLS هي اللي بتقرر، والحارس هنا بيمنع الشاشة من إنها
// تبقى هي الحارس.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { callerOf, canEditWorkspace, forbiddenEdit, forbiddenWorkspace } from "@/lib/api/workspace-guard";
import {
  planImport,
  problemCounts,
  remainingAfter,
  summaryLine,
  validateImportRows,
  type CsvProblem,
  type ImportRowInput,
} from "@/lib/products/csv-import";
import { DEFAULT_CURRENCY } from "@/lib/store/store-options";
import { logPriceChanges } from "@/lib/products/price-log";
import { humanError } from "@/lib/ui/error-text";
import { readAllRows } from "../../../../lib/inventory/read-all";

export const dynamic = "force-dynamic";

/** أقصى صفوف في الدفعة الواحدة: تحت سقف الطلب والوقت بمسافة، وصغيرة كفاية إن الفشل يبقى مفهوم. */
const MAX_WINDOW_ROWS = 2000;
const MAX_BYTES = 8 * 1024 * 1024;
/** الأسماء اللي بتترجع للمعاينة عشان الشاشة تعرف المكرر قبل ما تبدأ. */
const EXISTING_SAMPLE = 5000;

function refuse(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return refuse("not_configured", "قاعدة البيانات مش متظبطة في البيئة.", 500);

  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;

  const contentType = request.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");

  let form: FormData | null = null;
  let body: { workspace?: string; total?: number; done?: number; rejectedBefore?: number; rows?: ImportRowInput[] } = {};
  if (isJson) {
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return refuse("bad_body", "الجسم مش JSON — الشاشة بتبعت الدفعة كبيانات.", 400);
    }
  } else {
    try {
      form = await request.formData();
    } catch {
      return refuse("bad_body", "الطلب مش فورم — اختار الملف من الشاشة.", 400);
    }
  }

  const asked = String((isJson ? body.workspace : form?.get("workspace")) ?? request.headers.get("x-workspace-id") ?? "").trim();
  const editable = guard.caller.editorWorkspaceIds ?? [];
  const workspaceId = asked || (editable.length === 1 ? editable[0] : "");
  if (!workspaceId) return refuse("workspace_required", "اختار المتجر اللي المنتجات هتضاف فيه الأول.", 400);
  if (!(guard.caller.workspaceIds ?? []).includes(workspaceId)) return forbiddenWorkspace();
  if (!canEditWorkspace(guard.caller, workspaceId)) return forbiddenEdit();

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: request.headers.get("authorization") ?? "" } },
  });

  // المؤرشف بيتقرا مرة واحدة، للمعاينة والاستيراد: الفهرس الفريد في القاعدة بيشوفه، فلازم الصف
  // يتقاله «ده مؤرشف» بدل ما الدفعة كلها ترفض بخطأ قاعدة، أو يدخل نسخة تانية من منتج التاجر قافله.
  const archivedRead = await sb
    .from("store_products")
    .select("name,sku")
    .eq("workspace_id", workspaceId)
    .not("deleted_at", "is", null)
    .limit(EXISTING_SAMPLE);
  if (archivedRead.error) console.error(`products/import: archived_read_failed: ${archivedRead.error.message}`);
  const archivedNames = ((archivedRead.data ?? []) as Array<{ name?: string | null }>).map((row) => String(row.name ?? ""));
  const archivedSkus = ((archivedRead.data ?? []) as Array<{ sku?: string | null }>).map((row) => String(row.sku ?? "")).filter(Boolean);

  // ---------- المعاينة: الملف كله، من غير كتابة ----------
  if (!isJson) {
    const file = form?.get("file");
    if (!(file instanceof File)) return refuse("no_file", "مفيش ملف في الطلب — اختار ملف CSV الأول.", 400);
    if (file.size > MAX_BYTES) return refuse("too_large", "الملف أكبر من 8 ميجا — قسّمه وارفع جزء جزء.", 413);

    // **الصفحة الأولى مش المتجر.** `limit(5000)` بيرجع ١٠٠٠ صف بالكتير (سقف PostgREST لكل صفحة)،
    // فمتجر فيه ١١١٦ منتج كان بيتقري منه ١٠٠٠ — والمعاينة تقول «هيدخل ٣١» لـ٤٠ صف مكرر، والحقيقة صفر.
    const existing = await readAllRows<{ name?: string | null }>(
      (from, to) =>
        sb
          .from("store_products")
          .select("name")
          .eq("workspace_id", workspaceId)
          .is("deleted_at", null)
          .order("created_at", { ascending: true })
          .range(from, to),
      1000,
      10,
      2,
    );
    if (existing.error) {
      return refuse("read_failed", humanError(existing.error, "مقدرناش نقرا منتجات المتجر — جرّب تاني."), 500);
    }
    const existingNames = existing.rows.map((row) => String(row.name ?? ""));

    // أكواد الصنف الموجودة. لو العمود لسه ماجاش (دفعة قبل الميجريشن)، الاستيراد بيكمّل بلا فحص كود
    // **ويقول كده في الرد** — بدل ما يرفض الملف كله أو يعدّي وهو ساكت.
    const skuRead = await sb
      .from("store_products")
      .select("sku")
      .eq("workspace_id", workspaceId)
      .not("sku", "is", null)
      .limit(EXISTING_SAMPLE);
    const skuUnavailable = Boolean(skuRead.error);
    if (skuRead.error) console.error(`products/import: sku_read_failed: ${skuRead.error.message}`);
    const existingSkus = ((skuRead.data ?? []) as Array<{ sku?: string | null }>).map((row) => String(row.sku ?? ""));

    const plan = planImport({
      bytes: new Uint8Array(await file.arrayBuffer()),
      existing: existingNames,
      existingSkus,
      archived: archivedNames,
      archivedSkus,
      defaultCurrency: DEFAULT_CURRENCY,
    });
    return NextResponse.json({
      ok: true,
      mode: "preview",
      total: plan.total,
      accepted: plan.accepted.length,
      rejected: plan.rejected.length,
      problems: plan.problems,
      byColumn: problemCounts(plan.problems),
      missingColumns: plan.missingColumns,
      fileProblem: plan.fileProblem,
      // الشاشة بتحتاج الأسماء دي عشان تحسب المكرر وهي بتقسّم الدفعات.
      existing: existingNames.slice(0, EXISTING_SAMPLE),
      // لو القراية مكمّلتش، عدد المكرر ناقص — والرد بيقول كده بدل ما الشاشة تدّعي رقم كامل.
      existingComplete: existing.complete,
      existingSkus: existingSkus.slice(0, EXISTING_SAMPLE),
      skuUnavailable,
      summary: summaryLine({ accepted: plan.accepted.length, rejected: plan.rejected.length, total: plan.total }, plan.ignoredColumns),
      ignoredColumns: plan.ignoredColumns,
      // صفوف على منتجات مؤرشفة: مش «مكرر» ومش خطأ في الملف — استرجاع من الأرشيف.
      archived: plan.problems.filter((problem) => problem.column === "الأرشيف").length,
    });
  }

  // ---------- الكتابة: دفعة واحدة ----------
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) return refuse("no_rows", "الدفعة فاضية — مفيش صفوف تتحفظ.", 400);
  if (rows.length > MAX_WINDOW_ROWS) {
    return refuse("window_too_big", `الدفعة فيها ${rows.length} صف — الحد ${MAX_WINDOW_ROWS} في الطلب.`, 413);
  }
  const total = Number.isFinite(body.total) ? Math.max(0, Number(body.total)) : rows.length;
  const done = Number.isFinite(body.done) ? Math.max(0, Number(body.done)) : 0;

  // المكرر بيتقري لهذه الدفعة بس: `.in` على أسماء الدفعة أدق من قراية كل كتالوج المتجر.
  const names = [...new Set(rows.map((row) => String(row.name ?? "").trim()).filter(Boolean))];
  const existing = names.length
    ? await sb.from("store_products").select("name").eq("workspace_id", workspaceId).in("name", names).limit(names.length)
    : { data: [], error: null };
  if (existing.error) {
    return refuse("read_failed", humanError(existing.error, "مقدرناش نتأكد من الأسماء الموجودة — جرّب تاني."), 500);
  }
  const existingNames = ((existing.data ?? []) as Array<{ name?: string | null }>).map((row) => String(row.name ?? ""));

  const skuNames = [...new Set(rows.map((row) => String(row.sku ?? "").trim()).filter(Boolean))];
  const skuRead = skuNames.length
    ? await sb.from("store_products").select("sku").eq("workspace_id", workspaceId).in("sku", skuNames).limit(skuNames.length)
    : { data: [], error: null };
  const skuUnavailable = Boolean(skuRead.error);
  if (skuRead.error) console.error(`products/import: sku_read_failed: ${skuRead.error.message}`);
  const existingSkus = ((skuRead.data ?? []) as Array<{ sku?: string | null }>).map((row) => String(row.sku ?? ""));

  const checked = validateImportRows(rows, { existing: existingNames, existingSkus, archived: archivedNames, archivedSkus, defaultCurrency: DEFAULT_CURRENCY });
  const dbProblems: CsvProblem[] = [];
  let imported = 0;

  if (checked.accepted.length) {
    const wrote = await sb
      .from("store_products")
      .insert(
        checked.accepted.map((row) => ({
          workspace_id: workspaceId,
          name: row.name,
          price: row.price,
          sale_price: row.salePrice,
          currency: row.currency,
          collection: row.collection,
          description: row.description,
          stock: row.stock,
          // الكود بيتقص قبل الكتابة: مسافات لوحدها مش كود، وبتتخزن `null` مش نص أبيض. الفهرس
          // الفريد في القاعدة بيعمل نفس التقص (`btrim`) كحارس أخير — والاتنين مش بديل عن التاني.
          sku: String(row.sku ?? "").trim() || null,
          active: true,
          images: [] as string[],
          product_url: "",
        })),
      )
      .select("id");
    if (wrote.error) {
      const reason = humanError(wrote.error, "الحفظ مامشيش — جرّب ترفع الدفعة تاني.");
      for (const row of checked.accepted) dbProblems.push({ line: row.line, column: "الحفظ", message: reason });
    } else {
      imported = (wrote.data ?? []).length;
      // الاستيراد بيسيب سجل: كل منتج دخل من الملف بياخد سطره «بلا سعر ← السعر» — عشان السجل يبدأ من
      // أول رقم اتحط، مش من أول تعديل يدوي بعده. النداء واحد للدفعة، مش سطر بسطر.
      const ids = ((wrote.data ?? []) as Array<{ id?: string }>).map((row) => String(row.id ?? "")).filter(Boolean);
      if (ids.length) {
        await logPriceChanges(
          sb,
          ids.map((productId, index) => ({
            workspaceId,
            productId,
            before: { price: null, salePrice: null },
            after: { price: checked.accepted[index]?.price ?? null, salePrice: checked.accepted[index]?.salePrice ?? null },
            currency: checked.accepted[index]?.currency ?? DEFAULT_CURRENCY,
            source: "import" as const,
            changedBy: guard.caller.userId,
          })),
        );
      }
      if (imported !== checked.accepted.length) {
        // القراية بتقول مين نزل فعلًا: الصفوف اللي مش موجودة بتاخد سطرها وسببها بدل «فشل».
        const wanted = checked.accepted.map((row) => row.name);
        const check = await sb
          .from("store_products")
          .select("name")
          .eq("workspace_id", workspaceId)
          .in("name", wanted)
          .limit(wanted.length);
        const present = new Set(((check.data ?? []) as Array<{ name?: string | null }>).map((row) => String(row.name ?? "")));
        for (const row of checked.accepted) {
          if (present.has(row.name)) continue;
          dbProblems.push({ line: row.line, column: "الحفظ", message: "الصف مانزلش في قاعدة البيانات — جرّب ترفعه تاني." });
        }
      }
    }
  }

  const problems = [...checked.problems, ...dbProblems];
  // الرفض اللي اتقرر قبل الكتابة (في المعاينة) بييجي مع الطلب: من غيره الرد بيقول «اترفض 0» والشاشة
  // بتقول 5 — نفس الاستيراد برقمين. الإجمالي هنا هو اللي بيتقال، والملخص بيتولد منه مش من عدّاد تاني.
  const rejectedBefore = Number.isFinite(body.rejectedBefore) ? Math.max(0, Number(body.rejectedBefore)) : 0;
  const rejectedTotal = rejectedBefore + problems.length;
  // اللي دخل فعلًا من أول الملف: المتحسب قبل الدفعة ناقص المرفوض قبله (المرفوض مش داخل)، زايد دفعة
  // النهاردة. طرح `done - rejectedTotal` غلط لأن `done` بيعد المرفوض مرتين.
  const importedTotal = Math.max(0, done - rejectedTotal + problems.length + imported);
  const remaining = remainingAfter({ total, done, imported, rejected: problems.length });
  return NextResponse.json({
    ok: true,
    mode: "commit",
    imported,
    importedTotal,
    rejected: rejectedTotal,
    rejectedThisBatch: problems.length,
    problems,
    byColumn: problemCounts(problems),
    total,
    done: done + imported,
    remaining,
    complete: remaining === 0,
    skuUnavailable,
    summary: summaryLine({ accepted: importedTotal, rejected: rejectedTotal, total }),
  });
}
