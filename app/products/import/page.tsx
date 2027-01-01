"use client";
// استيراد المنتجات من ملف CSV: معاينة الأول، وبعدين استيراد، وتقرير بيقول كل صف راح فين.
//
// الشاشة مابتقولش «تم» ولا «فشل»: بتقول «دخل 115 · اترفض 5 من 120» وبتفصّل الخمسة بسطرهم
// وعمودهم وسببهم. تاجر بيستورد 120 منتج ويلاقي 115 من غير ما يعرف الخمسة راحوا فين = تاجر مش واثق
// في المتجر كله. فالمعاينة والتقرير بيقروا من نفس الرد: الأول قبل الكتابة، والتاني بعدها.
import { useRef, useState } from "react";
import { Shell } from "../../../components/shell";
import { Banner, Button, Card, PageHeader } from "../../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { chosenWorkspace } from "@/lib/workspaces/active";
import { humanError } from "@/lib/ui/error-text";

type Problem = { line: number; column: string; message: string };

type Report = {
  mode: "preview" | "commit";
  total: number;
  accepted: number;
  rejected: number;
  inserted?: number;
  problems: Problem[];
  byColumn: Array<{ column: string; rows: number }>;
  missingColumns: string[];
  fileProblem: string | null;
  summary: string;
};

export default function ImportProductsPage() {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(picked: File, mode: "preview" | "commit") {
    setBusy(mode);
    setError(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      const form = new FormData();
      form.append("file", picked);
      form.append("mode", mode);
      const workspace = chosenWorkspace();
      if (workspace) form.append("workspace", workspace);
      const reply = await fetch("/api/products/import", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, ...(workspace ? { "x-workspace-id": workspace } : {}) },
        body: form,
      });
      const body = (await reply.json().catch(() => ({}))) as Report & { ok?: boolean; message?: string };
      if (!reply.ok || !body.ok) {
        setError(body.message || "الملف ماتقراش — جرّب ترفعه تاني.");
        return;
      }
      setReport(body);
    } catch (failure) {
      setError(humanError(failure, "الملف ماتقراش — اتأكد من النت وجرّب تاني."));
    } finally {
      setBusy(null);
    }
  }

  const pick = (picked: File | null | undefined) => {
    if (!picked) return;
    setFile(picked);
    setReport(null);
    void send(picked, "preview");
  };

  const accepted = report?.mode === "preview" ? report.accepted : 0;
  const imageRows = report?.byColumn.find((row) => row.column === "الصورة")?.rows ?? 0;

  return (
    <Shell title="استيراد منتجات">
      <PageHeader
        title="استيراد منتجات"
        eyebrow="المنتجات"
        description="ملف CSV فيه الاسم والسعر. الأعمدة الاختيارية: الكمية، سعر العرض، العملة، المجموعة، الوصف."
        actions={<Button href="/products" kind="tertiary" size="sm">رجوع للمنتجات</Button>}
      />

      <Card>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              pick(event.target.files?.[0]);
              event.target.value = "";
            }}
            style={{ display: "none" }}
          />
          <Button kind="secondary" size="sm" loading={busy === "preview"} onClick={() => fileInput.current?.click()}>
            اختار ملف CSV
          </Button>
          {file ? <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{file.name}</span> : null}
          {report?.mode === "preview" ? (
            <Button
              size="sm"
              loading={busy === "commit"}
              disabled={accepted === 0}
              why={accepted === 0 ? "مفيش صف سليم في الملف — أصلح الأسباب اللي تحت وارفع تاني." : undefined}
              onClick={() => file && void send(file, "commit")}
            >
              {`استورد ${accepted} صف`}
            </Button>
          ) : null}
        </div>
        {error ? (
          <p role="alert" style={{ marginTop: 10, fontSize: 12, color: "var(--danger-text, #b42318)" }}>{error}</p>
        ) : null}
      </Card>

      {report ? (
        <Card>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
            {report.mode === "preview" ? `هيدخل ${report.accepted} · هيترفض ${report.rejected} من ${report.total}` : report.summary}
          </p>
          {report.fileProblem ? (
            <p role="alert" style={{ marginTop: 8, fontSize: 12, color: "var(--danger-text, #b42318)" }}>{report.fileProblem}</p>
          ) : null}
          {report.missingColumns.length ? (
            <p role="alert" style={{ marginTop: 8, fontSize: 12, color: "var(--danger-text, #b42318)" }}>
              {`العنوان ناقصه: ${report.missingColumns.join(" · ")}`}
            </p>
          ) : null}
          {imageRows ? (
            <p style={{ marginTop: 8, fontSize: 12, color: "var(--text-secondary)" }}>
              {`${imageRows} صف اترفضوا لأن فيهم صورة — الصور بتترفع من فورم المنتج بعد الاستيراد، مش من الملف.`}
            </p>
          ) : null}
          {report.byColumn.length ? (
            <p style={{ marginTop: 8, fontSize: 12, color: "var(--text-secondary)" }}>
              {report.byColumn.map((row) => `${row.column}: ${row.rows}`).join(" · ")}
            </p>
          ) : null}

          {report.problems.length ? (
            <div style={{ marginTop: 12 }}>
              <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 600 }}>الصفوف المرفوضة</p>
              <div style={{ display: "grid", gap: 6 }}>
                {report.problems.slice(0, 200).map((problem, index) => (
                  <div key={`${problem.line}-${problem.column}-${index}`} style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    {`سطر ${problem.line} · ${problem.column}: ${problem.message}`}
                  </div>
                ))}
              </div>
              {report.problems.length > 200 ? (
                <p style={{ marginTop: 6, fontSize: 11, color: "var(--text-secondary)" }}>
                  {`وفي ${report.problems.length - 200} سبب كمان — أول 200 بس اللي معروضين.`}
                </p>
              ) : null}
            </div>
          ) : null}

          {report.mode === "commit" ? (
            <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button href="/products" size="sm">شوف المنتجات</Button>
              <Button kind="tertiary" size="sm" onClick={() => { setFile(null); setReport(null); setError(null); }}>
                استورد ملف تاني
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {report?.mode === "commit" && report.inserted !== undefined && report.inserted !== report.accepted ? (
        <Banner tone="warning" title="الاستيراد خلص بفرق">
          {`دخل ${report.inserted} من ${report.accepted} صف سليم — الباقي اترفض والحفظ بيقول سببه تحت.`}
        </Banner>
      ) : null}
    </Shell>
  );
}
