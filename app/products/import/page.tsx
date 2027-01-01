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
import { planImport, summaryLine, type CsvProblem, type ImportPlan } from "@/lib/products/csv-import";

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
  const [finished, setFinished] = useState(false);

  const workspace = () => {
    const picked = chosenWorkspace();
    return picked && picked !== "local" ? picked : null;
  };

  async function previewFile(picked: File) {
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
      setPlan(planImport({ bytes: buffer, existing: body.existing ?? [] }));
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
    let sent = 0;
    let imported = 0;
    let rejected = from.rejected.length;
    const collected: Problem[] = [...from.problems];
    setProblems(collected);
    setProgress({ total: from.total, done: rejected, imported, rejected, remaining: from.total - rejected, batches: 0 });
    // كل الصفوف مرفوضة: مفيش دفعة هتتبعت، والملف خلص — والعدّاد يقول صفر مش «فاضل» من رقم المعاينة.
    if (!accepted.length) {
      setProgress({ total: from.total, done: rejected, imported: 0, rejected, remaining: 0, batches: 0 });
      setFinished(true);
      return;
    }

    try {
      const { data: session } = await supabase().auth.getSession();
      const auth = session.session?.access_token ?? "";
      const pickedWorkspace = workspace();
      let batches = 0;
      while (sent < accepted.length) {
        const window = accepted.slice(sent, sent + WINDOW).map((row) => ({
          line: row.line,
          name: row.name,
          price: row.price,
          salePrice: row.salePrice,
          currency: row.currency,
          stock: row.stock,
          collection: row.collection,
          description: row.description,
        }));
        const reply = await fetch("/api/products/import", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${auth}`,
            ...(pickedWorkspace ? { "x-workspace-id": pickedWorkspace } : {}),
          },
          body: JSON.stringify({ workspace: pickedWorkspace, total: from.total, done: rejected + sent, rows: window }),
        });
        const body = (await reply.json().catch(() => ({}))) as {
          ok?: boolean;
          imported?: number;
          rejected?: number;
          problems?: Problem[];
          remaining?: number;
          done?: number;
          complete?: boolean;
          message?: string;
        };
        if (!reply.ok || !body.ok) {
          setError(body.message || "الدفعة ماتحفظتش — اللي دخل لحد هنا محفوظ، وتقدر تكمّل.");
          setPaused(true);
          return;
        }
        batches += 1;
        sent += window.length;
        imported += body.imported ?? 0;
        const windowProblems = body.problems ?? [];
        rejected += windowProblems.length;
        collected.push(...windowProblems);
        setProblems([...collected]);
        setProgress({
          total: from.total,
          done: rejected + sent,
          imported,
          rejected,
          remaining: Math.max(0, body.remaining ?? from.total - rejected - sent),
          batches,
        });
        if (body.complete) {
          setFinished(true);
          return;
        }
      }
      // آخر دفعة: لو الصفوف خلصت يبقى الملف اتغطى كله.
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
              onClick={() => (paused && plan ? void importAll(plan) : plan ? void importAll(plan) : undefined)}
            >
              {paused ? "كمّل الاستيراد" : `استورد ${plan.accepted.length} صف`}
            </Button>
          ) : null}
        </div>
        {error ? (
          <p role="alert" style={{ marginTop: 10, fontSize: 12, color: "var(--danger-text, #b42318)" }}>{error}</p>
        ) : null}
      </Card>

      {counts ? (
        <Card title={finished ? "التقرير" : "المعاينة"}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
            {finished
              ? summaryLine({ accepted: progress?.imported ?? 0, rejected: progress?.rejected ?? 0, total: progress?.total ?? 0 })
              : `هيدخل ${plan?.accepted.length ?? preview?.accepted ?? 0} · هيترفض ${preview?.rejected ?? 0} من ${counts.total}`}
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
