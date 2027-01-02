"use client";
// استيراد المنتجات من ملف CSV: معاينة الأول، وبعدين دفعات صغيرة، وتقرير بيقول كل صف راح فين.
//
// الشاشة مابتقولش «تم» ولا «فشل»: بتقول «دخل 115 · اترفض 5 من 120» وبتفصّل الخمسة بسطرهم وعمودهم
// وسببهم. والملف الكبير بيتبعت **دفعات**: كل دفعة ردها بيقول دخل كام وفاضل كام، والشاشة مابتقولش
// «خلص» غير لما `remaining` يوصل صفر. ملف 100 ألف صف بيتوقف عند رقم معروف، مش عند 34 ألف في صمت.
import { useRef, useState } from "react";
import { Shell } from "../../../components/shell";
import { Banner, Button, Card, PageHeader } from "../../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { chosenWorkspace } from "@/lib/workspaces/active";
import { humanError } from "@/lib/ui/error-text";
import { ignoredColumnsNote, planImport, summaryLine, type CsvProblem, type ImportPlan } from "@/lib/products/csv-import";

type Problem = CsvProblem;

type Preview = {
  total: number;
  accepted: number;
  rejected: number;
  problems: Problem[];
  byColumn: Array<{ column: string; rows: number }>;
  missingColumns: string[];
  fileProblem: string | null;
  existing: string[];
  existingSkus?: string[];
  skuUnavailable?: boolean;
  ignoredColumns?: string[];
  summary: string;
};

type Progress = { total: number; done: number; imported: number; rejected: number; remaining: number; batches: number };

/** حجم الدفعة الواحدة. الرقم ده هو اللي بيحوّل ملف 100 ألف من «طلب بيموت» لـ200 طلب قصير. */
const WINDOW = 500;

export default function ImportProductsPage() {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  // ملخص السيرفر نفسه (بنفس عدّاداته) — الشاشة مابتألفش رقماً تاني جانب رقم الرد.
  const [serverSummary, setServerSummary] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  // مكان الاستيراد: بيتحفظ بره الدالة عشان «كمّل» يبدأ من آخر صف وقف عنده، مش من أول الملف.
  // من غير ده، الضغط على «كمّل» بيبعت الصفوف اللي دخلت خلاص، والسيرفر بيرفضها كتكرار — فالعدّاد
  // بيقول «اترفض» على صفوف نجحت، والتقرير النهائي بيبقى أقل من الحقيقة.
  const run = useRef({ cursor: 0, imported: 0, windowRejected: 0, batches: 0 });

  const workspace = () => {
    const picked = chosenWorkspace();
    return picked && picked !== "local" ? picked : null;
  };

  async function previewFile(picked: File) {
    run.current = { cursor: 0, imported: 0, windowRejected: 0, batches: 0 };
    setBusy("preview");
    setError(null);
    setPreview(null);
    setPlan(null);
    setProgress(null);
    setProblems([]);
    setPaused(false);
    setFinished(false);
    try {
      const buffer = new Uint8Array(await picked.arrayBuffer());
      setBytes(buffer);
      const form = new FormData();
      form.append("file", picked);
      const pickedWorkspace = workspace();
      if (pickedWorkspace) form.append("workspace", pickedWorkspace);
      // القراية دي جوه الـtry: فشل الجلسة بيرجع رسالة للشاشة، مش فعل ساكت.
      const { data } = await supabase().auth.getSession();
      const reply = await fetch("/api/products/import", {
        method: "POST",
        headers: { authorization: `Bearer ${data.session?.access_token ?? ""}`, ...(pickedWorkspace ? { "x-workspace-id": pickedWorkspace } : {}) },
        body: form,
      });
      const body = (await reply.json().catch(() => ({}))) as Preview & { ok?: boolean; message?: string };
      if (!reply.ok || !body.ok) {
        setError(body.message || "الملف ماتقراش — جرّب ترفعه تاني.");
        return;
      }
      setPreview(body);
      setProblems(body.problems);
      // نفس الفحص بيتعمل هنا كمان عشان الشاشة تقدر تقسم الصفوف السليمة على دفعات.
      setPlan(planImport({ bytes: buffer, existing: body.existing ?? [], existingSkus: body.existingSkus ?? [] }));
    } catch (failure) {
      setError(humanError(failure, "الملف ماتقراش — اتأكد من النت وجرّب تاني."));
    } finally {
      setBusy(null);
    }
  }

  async function importAll(from: ImportPlan) {
    setBusy("commit");
    setError(null);
    setPaused(false);
    const accepted = from.accepted;
    const rejectedBase = from.rejected.length;
    const collected: Problem[] = [...problems];
    if (!run.current.batches) {
      // أول تشغيل: القايمة بتبدأ بأسباب المعاينة. التشغيل اللي بعده بيكمّل على نفس القايمة.
      collected.length = 0;
      collected.push(...from.problems);
      setProblems([...collected]);
    }
    // كل الصفوف مرفوضة: مفيش دفعة هتتبعت، والملف خلص — والعدّاد يقول صفر مش «فاضل» من رقم المعاينة.
    if (!accepted.length) {
      setProgress({ total: from.total, done: rejectedBase, imported: 0, rejected: rejectedBase, remaining: 0, batches: 0 });
      setFinished(true);
      return;
    }

    try {
      const { data: session } = await supabase().auth.getSession();
      const auth = session.session?.access_token ?? "";
      const pickedWorkspace = workspace();
      while (run.current.cursor < accepted.length) {
        const window = accepted.slice(run.current.cursor, run.current.cursor + WINDOW).map((row) => ({
          line: row.line,
          name: row.name,
          price: row.price,
          salePrice: row.salePrice,
          currency: row.currency,
          stock: row.stock,
          collection: row.collection,
          description: row.description,
          // الكود كان بيتقرا في المعاينة وبيسقط هنا: الشاشة بتبني كل صف للكتابة بنفسها، و`sku` مكانش
          // في القايمة — فالعمود «اتعرف» ومااتخزنش، والتاجر فاكر إنه محفوظ.
          sku: row.sku,
        }));
        const doneBefore = rejectedBase + run.current.windowRejected + run.current.cursor;
        const reply = await fetch("/api/products/import", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${auth}`,
            ...(pickedWorkspace ? { "x-workspace-id": pickedWorkspace } : {}),
          },
          // الرفض اللي اتقرر في المعاينة بيتبعت مع الدفعة: من غيره الرد بيقول «اترفض 0» والشاشة 5.
          body: JSON.stringify({
            workspace: pickedWorkspace,
            total: from.total,
            done: doneBefore,
            rejectedBefore: rejectedBase,
            rows: window,
          }),
        });
        const body = (await reply.json().catch(() => ({}))) as {
          ok?: boolean;
          imported?: number;
          rejected?: number;
          problems?: Problem[];
          remaining?: number;
          complete?: boolean;
          summary?: string;
          message?: string;
        };
        if (!reply.ok || !body.ok) {
          setError(body.message || "الدفعة ماتحفظتش — اللي دخل لحد هنا محفوظ، وتقدر تكمّل.");
          setPaused(true);
          return;
        }
        if (body.summary) setServerSummary(body.summary);
        const windowProblems = body.problems ?? [];
        run.current.cursor += window.length;
        run.current.imported += body.imported ?? 0;
        run.current.windowRejected += windowProblems.length;
        run.current.batches += 1;
        collected.push(...windowProblems);
        setProblems([...collected]);
        setProgress({
          total: from.total,
          done: rejectedBase + run.current.windowRejected + run.current.cursor,
          imported: run.current.imported,
          rejected: rejectedBase + run.current.windowRejected,
          remaining: Math.max(0, body.remaining ?? from.total - rejectedBase - run.current.windowRejected - run.current.cursor),
          batches: run.current.batches,
        });
        if (body.complete) {
          setFinished(true);
          return;
        }
      }
      // آخر دفعة اتبعتت: الملف اتغطى كله.
      setFinished(true);
    } catch (failure) {
      setError(humanError(failure, "النت قطع في نص الاستيراد — اللي دخل لحد هنا محفوظ، وتقدر تكمّل."));
      setPaused(true);
    } finally {
      setBusy(null);
    }
  }

  const imageRows = problems.filter((problem) => problem.column === "الصورة").length;
  const counts = progress ?? (preview ? { total: preview.total, done: 0, imported: 0, rejected: preview.rejected, remaining: preview.total - preview.rejected, batches: 0 } : null);
  const canImport = Boolean(plan && plan.accepted.length > 0) && !busy && !finished;

  return (
    <Shell title="استيراد منتجات">
      <PageHeader
        title="استيراد منتجات"
        eyebrow="المنتجات"
        description="ملف CSV فيه الاسم والسعر. الأعمدة الاختيارية: الكمية، سعر العرض، العملة، المجموعة، الوصف."
        actions={<Button href="/products" kind="tertiary" size="sm">رجوع للمنتجات</Button>}
      />

      <Card title="الملف">
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const picked = event.target.files?.[0];
              event.target.value = "";
              if (!picked) return;
              setFile(picked);
              void previewFile(picked);
            }}
            style={{ display: "none" }}
          />
          <Button kind="secondary" size="sm" loading={busy === "preview"} onClick={() => fileInput.current?.click()}>
            اختار ملف CSV
          </Button>
          {file ? <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{file.name}</span> : null}
          {plan && plan.accepted.length > 0 ? (
            <Button
              size="sm"
              loading={busy === "commit"}
              disabled={!canImport}
              why={!canImport && finished ? "الملف ده اتستورد خلاص — اختار ملف تاني." : undefined}
              onClick={() => (plan ? void importAll(plan) : undefined)}
            >
              {paused ? "كمّل الاستيراد" : `استورد ${plan.accepted.length} صف`}
            </Button>
          ) : null}
        </div>
        {error ? (
          <p role="alert" style={{ marginTop: 10, fontSize: 12, color: "var(--danger-text, #b42318)" }}>{error}</p>
        ) : null}
      </Card>

      {/* الحالة ظاهرة طول الوقت: بعد الرفع الشاشة مابتفضلش ساكتة على «بيستورد» ولا على رقم من غير معنى.
          آخر دفعة · دخل · اترفض · فاضل — و`role="status"` عشان قارئ الشاشة يعلن التقدّم بدل ما يسكت. */}
      {progress ? (
        <Card title="حالة الاستيراد">
          <div role="status" aria-live="polite" style={{ display: "grid", gap: 6, fontSize: 13 }}>
            <span>{`آخر دفعة ${progress.batches} من ${Math.max(1, Math.ceil((plan?.accepted.length ?? 0) / WINDOW))}`}</span>
            <span style={{ fontWeight: 600 }}>{`دخل ${progress.imported} · اترفض ${progress.rejected} · فاضل ${progress.remaining} من ${progress.total}`}</span>
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              {finished
                ? "خلص — كل صف في الملف اتغطى."
                : paused
                  ? "واقف في النص — «كمّل الاستيراد» بيكمّل من آخر صف وقف عنده."
                  : busy === "commit"
                    ? "بيستورد دلوقتي…"
                    : "جاهز للاستيراد."}
            </span>
          </div>
        </Card>
      ) : null}

      {counts ? (
        <Card title={finished ? "التقرير" : "المعاينة"}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
            {finished
              ? serverSummary ?? summaryLine({ accepted: progress?.imported ?? 0, rejected: progress?.rejected ?? 0, total: progress?.total ?? 0 })
              : `هيدخل ${plan?.accepted.length ?? preview?.accepted ?? 0} · هيترفض ${preview?.rejected ?? 0} من ${counts.total}${ignoredColumnsNote(preview?.ignoredColumns ?? [])}`}
          </p>
          {progress ? (
            <p style={{ marginTop: 6, fontSize: 12, color: "var(--text-secondary)" }}>
              {`دخل ${progress.imported} · اترفض ${progress.rejected} · فاضل ${progress.remaining} من ${progress.total}` +
                (progress.batches ? ` — الدفعة ${progress.batches}` : "")}
            </p>
          ) : null}
          {preview?.fileProblem ? (
            <p role="alert" style={{ marginTop: 8, fontSize: 12, color: "var(--danger-text, #b42318)" }}>{preview.fileProblem}</p>
          ) : null}
          {preview?.skuUnavailable ? (
            <p role="alert" style={{ marginTop: 8, fontSize: 12, color: "var(--danger-text, #b42318)" }}>
              أكواد الصنف مش متاحة للفحص دلوقتي — التكرار في الكود مش هيتوقف في الاستيراد ده.
            </p>
          ) : null}
          {preview?.missingColumns.length ? (
            <p role="alert" style={{ marginTop: 8, fontSize: 12, color: "var(--danger-text, #b42318)" }}>
              {`العنوان ناقصه: ${preview.missingColumns.join(" · ")}`}
            </p>
          ) : null}
          {imageRows ? (
            <p style={{ marginTop: 8, fontSize: 12, color: "var(--text-secondary)" }}>
              {`${imageRows} صف اترفضوا لأن فيهم صورة — الصور بتترفع من فورم المنتج بعد الاستيراد، مش من الملف.`}
            </p>
          ) : null}

          {problems.length ? (
            <div style={{ marginTop: 12 }}>
              <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 600 }}>الصفوف المرفوضة</p>
              <div style={{ display: "grid", gap: 6 }}>
                {problems.slice(0, 200).map((problem, index) => (
                  <div key={`${problem.line}-${problem.column}-${index}`} style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    {`سطر ${problem.line} · ${problem.column}: ${problem.message}`}
                  </div>
                ))}
              </div>
              {problems.length > 200 ? (
                <p style={{ marginTop: 6, fontSize: 11, color: "var(--text-secondary)" }}>
                  {`وفي ${problems.length - 200} سبب كمان — أول 200 بس اللي معروضين.`}
                </p>
              ) : null}
            </div>
          ) : null}

          {finished ? (
            <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button href="/products" size="sm">شوف المنتجات</Button>
              <Button
                kind="tertiary"
                size="sm"
                onClick={() => {
                  setFile(null);
                  setBytes(null);
                  setPreview(null);
                  setPlan(null);
                  setProgress(null);
                  setProblems([]);
                  setError(null);
                  setFinished(false);
                  setPaused(false);
                  run.current = { cursor: 0, imported: 0, windowRejected: 0, batches: 0 };
                }}
              >
                استورد ملف تاني
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {paused ? (
        <Banner tone="warning" title="الاستيراد وقف في النص">
          {`دخل ${progress?.imported ?? 0} · اترفض ${progress?.rejected ?? 0} · فاضل ${progress?.remaining ?? 0} من ${progress?.total ?? 0}. اللي دخل محفوظ — «كمّل الاستيراد» بيكمّل من آخر صف وقف عنده.`}
        </Banner>
      ) : null}
    </Shell>
  );
}
