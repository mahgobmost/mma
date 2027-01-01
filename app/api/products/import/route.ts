// استيراد المنتجات من CSV: معاينة قبل الكتابة، وتقرير بعدها، وكل صف مرفوض بيرجع بسبب ورقم سطر وعمود.
//
// القاعدة اللي الراوت ده بيحرسها: **الرد هو التقرير**. الاستيراد مش بيرجع «تم» وخلاص — بيرجع عدد
// اللي دخل، وعدد اللي اترفض، ولكل صف مرفوض سطره وعموده وسببه. صف بيتسقط بصمت معناه تاجر فاكر إن
// عنده 120 منتج وعنده 115.
//
// والكتابة بتحصل بالجلسة زي باقي كتابات المتجر: RLS هي اللي بتقرر، والحارس هنا بيمنع الشاشة من
// إنها تبقى هي الحارس.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { callerOf, canEditWorkspace, forbiddenEdit, forbiddenWorkspace } from "@/lib/api/workspace-guard";
import { planImport, problemCounts, summaryLine, type CsvProblem } from "@/lib/products/csv-import";
import { DEFAULT_CURRENCY } from "@/lib/store/store-options";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

/** ملف 2000 صف هو سقف معقول للاستيراد الواحد؛ فوق كده التقسيم أوضح من انتظار طويل. */
const MAX_ROWS = 2000;
const MAX_BYTES = 4 * 1024 * 1024;

function refuse(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return refuse("not_configured", "قاعدة البيانات مش متظبطة في البيئة.", 500);

  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse("bad_body", "الطلب مش فورم — اختار الملف من الشاشة.", 400);
  }

  const asked = String(form.get("workspace") ?? request.headers.get("x-workspace-id") ?? "").trim();
  const editable = guard.caller.editorWorkspaceIds ?? [];
  const workspaceId = asked || (editable.length === 1 ? editable[0] : "");
  if (!workspaceId) return refuse("workspace_required", "اختار المتجر اللي المنتجات هتضاف فيه الأول.", 400);
  if (!(guard.caller.workspaceIds ?? []).includes(workspaceId)) return forbiddenWorkspace();
  if (!canEditWorkspace(guard.caller, workspaceId)) return forbiddenEdit();

  const file = form.get("file");
  if (!(file instanceof File)) return refuse("no_file", "مفيش ملف في الطلب — اختار ملف CSV الأول.", 400);
  if (file.size > MAX_BYTES) return refuse("too_large", "الملف أكبر من 4 ميجا — قسّمه وارفع جزء جزء.", 413);

  const mode = String(form.get("mode") ?? "preview") === "commit" ? "commit" : "preview";
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: request.headers.get("authorization") ?? "" } },
  });

  // أسماء اللي في المتجر دلوقتي: الصف اللي بيكرر واحد منهم بيترفض برسالة تقول كده.
  const existing = await sb
    .from("store_products")
    .select("name")
    .eq("workspace_id", workspaceId)
    .is("deleted_at", null)
    .limit(5000);
  if (existing.error) {
    return refuse("read_failed", humanError(existing.error, "مقدرناش نقرا منتجات المتجر — جرّب تاني."), 500);
  }
  const existingNames = ((existing.data ?? []) as Array<{ name?: string | null }>).map((row) => String(row.name ?? ""));

  const plan = planImport({
    bytes: new Uint8Array(await file.arrayBuffer()),
    existing: existingNames,
    defaultCurrency: DEFAULT_CURRENCY,
  });

  if (plan.total > MAX_ROWS) {
    return refuse("too_many_rows", `الملف فيه ${plan.total} صف — الحد ${MAX_ROWS} في المرة. قسّمه وارفع جزء جزء.`, 413);
  }

  const base = {
    total: plan.total,
    accepted: plan.accepted.length,
    rejected: plan.rejected.length,
    problems: plan.problems,
    byColumn: problemCounts(plan.problems),
    missingColumns: plan.missingColumns,
    fileProblem: plan.fileProblem,
    summary: summaryLine({ accepted: plan.accepted.length, rejected: plan.rejected.length, total: plan.total }),
  };

  if (mode === "preview") return NextResponse.json({ ok: true, mode: "preview", ...base });

  // الكتابة: إدخال واحد لكل الصفوف السليمة، وبعده قراية واحدة تقول إيه اللي نزل فعلًا.
  // اللف على الصفوف ونداء قاعدة البيانات في كل لفة بيقرب من سقف الـsubrequests في الـWorker ويموت
  // في النص ويقول «تم» — فالنداءين هنا مضمونين: واحد بيكتب، وواحد بيتحقق.
  const dbProblems: CsvProblem[] = [];
  let inserted = 0;
  if (plan.accepted.length) {
    const wrote = await sb
      .from("store_products")
      .insert(
        plan.accepted.map((row) => ({
          workspace_id: workspaceId,
          name: row.name,
          price: row.price,
          sale_price: row.salePrice,
          currency: row.currency,
          collection: row.collection,
          description: row.description,
          stock: row.stock,
          active: true,
          images: [] as string[],
          product_url: "",
        })),
      )
      .select("id");
    if (wrote.error) {
      // الدفعة كلها ماتكتبتش: كل صف بياخد السبب، ومفيش صف بيسكت.
      const reason = humanError(wrote.error, "الحفظ مامشيش — جرّب ترفع الملف تاني.");
      for (const row of plan.accepted) dbProblems.push({ line: row.line, column: "الحفظ", message: reason });
    } else {
      inserted = (wrote.data ?? []).length;
      if (inserted !== plan.accepted.length) {
        // بعض الصفوف نزلت وبعضها لأ: القراية بتقول مين نزل، والباقي بياخد سطره وسببه.
        const names = plan.accepted.map((row) => row.name);
        const check = await sb
          .from("store_products")
          .select("name")
          .eq("workspace_id", workspaceId)
          .in("name", names)
          .limit(names.length);
        const present = new Set(((check.data ?? []) as Array<{ name?: string | null }>).map((row) => String(row.name ?? "")));
        for (const row of plan.accepted) {
          if (present.has(row.name)) continue;
          dbProblems.push({ line: row.line, column: "الحفظ", message: "الصف مانزلش في قاعدة البيانات — جرّب ترفع الملف تاني." });
        }
      }
    }
  }

  const rejected = plan.rejected.length + dbProblems.length;
  const problems = [...plan.problems, ...dbProblems];
  return NextResponse.json({
    ok: true,
    mode: "commit",
    total: plan.total,
    accepted: plan.accepted.length,
    rejected,
    inserted,
    problems,
    byColumn: problemCounts(problems),
    missingColumns: plan.missingColumns,
    fileProblem: plan.fileProblem,
    summary: summaryLine({ accepted: inserted, rejected, total: plan.total }),
  });
}
