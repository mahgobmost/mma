"use client";
// Filling the brain, and approving what was filled.
//
// Two halves on one page, in the order a person works: pull the page, then read what came
// back. Every proposal shows its value, its tag and the sentence it came from — a value
// nobody can trace is a value nobody can approve. Approving writes through `bb_write()`, the
// one sanctioned path, so the brain keeps its versions and its permission checks.
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { REQUIRED_FIELD_COUNT } from "@/lib/brand/required-fields";
import { splitFields } from "@/lib/brand/approval";
import { BRAND_BRAIN_SECTIONS } from "@/lib/brand-brain/catalog";
import { BrainEditor } from "@/components/brain-editor";

type Project = { id: string; product_name: string; website: string | null };
type Proposal = {
  id: string;
  field: string;
  value: unknown;
  tag: "FACT" | "INFERENCE" | "ASSUMPTION";
  source: string | null;
  rationale: string | null;
  status: string;
};
type FillReport = { fromPastedText?: boolean; percent: number; filled: number; missing: number; written: number; autoApproved?: number; pendingReview?: number; missingFields: Array<{ field: string; reason: string | null }> };

const LABELS = new Map(BRAND_BRAIN_SECTIONS.flatMap((s) => s.fields.map((f) => [`${s.key}.${f.key}`, `${s.label} · ${f.label}`])));

const TAG_LABEL: Record<string, string> = { FACT: "حقيقة من الصفحة", INFERENCE: "استنتاج", ASSUMPTION: "افتراض" };

function asText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.entries(record)
      .map(([key, item]) => `${key}: ${String(item ?? "")}`)
      .join(" · ");
  }
  return String(value);
}


type PickerProject = { id: string; product_name: string; website: string | null };

/** The way in when the link has no id: every project, by the name the merchant gave it. */
function ProjectPicker() {
  const [rows, setRows] = useState<PickerProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const sb = supabase();
      const { id: workspaceId, error: wsError } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (wsError || !workspaceId) {
        setError(wsError ?? "مفيش مساحة عمل مرتبطة بحسابك.");
        setRows([]);
        return;
      }
      const read = await sb.from("projects").select("id,product_name,website").eq("workspace_id", workspaceId).is("deleted_at", null).order("created_at", { ascending: false });
      if (read.error) setError(read.error.message);
      setRows((read.data ?? []) as PickerProject[]);
    })();
  }, []);

  return (
    <section className="mb-6 border border-line p-4">
      <h2 className="mb-1 text-sm font-semibold">اختاري المشروع</h2>
      <p className="mb-3 text-xs text-muted">البراند برين بيتكتب لمشروع واحد: المنتج اللي بتسوّقي له.</p>
      {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
      {rows === null && <p className="text-sm text-muted">بيقرا المشاريع…</p>}
      {rows !== null && rows.length === 0 && !error && (
        <p className="text-sm text-muted">
          مفيش مشروع لسه. <Link href="/projects/new" className="btn btn-quiet">اعملي أول مشروع</Link>
        </p>
      )}
      {rows !== null && rows.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={`/brand/?id=${row.id}`} className="btn btn-quiet" style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                <span style={{ fontWeight: 700 }}>{row.product_name}</span>
                {row.website ? <span className="text-xs text-muted">{row.website}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BrandBrain() {
  const params = useSearchParams();
  // The link to the next stage appears when the brain can actually run, not before: a button that
  // opens a screen saying "nothing here yet" is worse than no button.
  const [brainCount, setBrainCount] = useState<number | null>(null);
  const projectId = params.get("id") ?? "";
  const [project, setProject] = useState<Project | null>(null);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [url, setUrl] = useState("");
  const [productName, setProductName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<FillReport | null>(null);
  const [showAuto, setShowAuto] = useState(false);
  const [pastedText, setPastedText] = useState("");

  const load = useCallback(async () => {
    if (!projectId) return;
    const sb = supabase();
    const [pRes, propRes] = await Promise.all([
      sb.from("projects").select("id,product_name,website").eq("id", projectId).maybeSingle(),
      sb.from("brand_brain_proposals").select("id,field,value,tag,source,rationale,status").eq("project_id", projectId).in("status", showAuto ? ["pending", "approved"] : ["pending"]).order("proposed_at", { ascending: false }).limit(200),
    ]);
    if (pRes.error) setError(pRes.error.message);
    else {
      setProject(pRes.data as Project);
      setUrl((current) => current || (pRes.data?.website as string | null) || "");
      setProductName((current) => current || String(pRes.data?.product_name ?? ""));
    }
    if (propRes.error) setError(propRes.error.message);
    else setProposals((propRes.data ?? []) as Proposal[]);
  }, [projectId, showAuto]);

  useEffect(() => {
    if (!projectId) return;
    let live = true;
    void supabase()
      .from("brand_brain_fields")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId)
      .is("deleted_at", null)
      .then(({ count }) => { if (live) setBrainCount(count ?? 0); });
    return () => { live = false; };
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  async function pull() {
    if (!projectId || (!url && pastedText.trim().length < 40)) return;
    setBusy("pull"); setError(null); setNotice(null); setReport(null);
    try {
      const sb = supabase();
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/brand/autofill", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ projectId, url: url || undefined, text: pastedText.trim() || undefined, productName }),
      });
      const body = (await res.json()) as FillReport & { ok?: boolean; message?: string };
      if (!res.ok || !body.ok) { setError(body.message ?? "السحب من الموقع فشل."); return; }
      setReport(body);
      setNotice(
        body.fromPastedText
          ? `اتسحب من النص اللي لصقته ${body.written} مقترح. ${body.missing} حقل النص مش بيقوله — مكتوبين تحت.`
          : `اتسحب من الصفحة ${body.written} مقترح. ${body.missing} حقل الصفحة مش بتقوله — مكتوبين تحت.`,
      );
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function approve(proposal: Proposal, mode: "auto" | "owner" = "owner") {
    setBusy(proposal.id); setError(null);
    try {
      const sb = supabase();
      const [section, ...rest] = proposal.field.split(".");
      const field = rest.join(".");
      const { error: writeError } = await sb.rpc("bb_write", {
        p_project: projectId,
        p_section: section,
        p_field: field,
        p_item: "default",
        p_value: proposal.value,
        p_tag: proposal.tag,
        p_source: proposal.source ?? "",
        p_confidence: "medium",
        p_reason: mode === "auto"
          ? "اعتماد تلقائي — مصدره صفحته (FACT + لينك)"
          : `اعتماد بقرار المستخدم — ${proposal.rationale ?? "مصدره مش صفحة"}`,
        p_author: mode === "auto" ? "auto" : "owner",
      });
      if (writeError) { setError(`مقدرناش نكتب الحقل: ${writeError.message}`); return; }
      const { error: statusError } = await sb.from("brand_brain_proposals").update({ status: "approved" }).eq("id", proposal.id);
      if (statusError) setError(statusError.message);
      setProposals((current) => current.filter((p) => p.id !== proposal.id));
    } finally {
      setBusy(null);
    }
  }

  async function approveAll() {
    setBusy("all");
    // Only what the owner's rule covers: a FACT quoted from its own page. Anything whose
    // source is not that page (a review pass, an inference) stays for him to decide.
    // The button is the owner pressing it: it approves everything on the page, including the
    // ones whose source is not their page. The line under the button says so, and each row
    // records whether it went in by the automatic rule or by his own decision.
    const pending = proposals.filter((p) => p.status === "pending");
    if (pending.length === 0) { setBusy(null); setNotice("مفيش مقترحات مستنية."); return; }
    const { auto } = splitFields(pending);
    for (const proposal of pending) {
      // Sequential on purpose: bb_write versions each field, and a burst would race the versions.
      // eslint-disable-next-line no-await-in-loop
      await approve(proposal, auto.includes(proposal) ? "auto" : "owner");
    }
    setBusy(null);
    setNotice(`اتعمد ${pending.length} مقترح: ${auto.length} بقاعدة «مصدره صفحته» و${pending.length - auto.length} بقرارك انت (مصدرهم مش الصفحة).`);
  }

  async function reject(proposal: Proposal) {
    setBusy(proposal.id);
    const sb = supabase();
    await sb.from("brand_brain_proposals").update({ status: "rejected" }).eq("id", proposal.id);
    setProposals((current) => current.filter((p) => p.id !== proposal.id));
    setBusy(null);
  }

  return (
    <Shell
      title={project ? `البراند برين — ${project.product_name}` : "البراند برين"}
      actions={
        brainCount !== null && brainCount >= REQUIRED_FIELD_COUNT ? (
          <Link href={`/run/?id=${projectId}`} className="btn btn-quiet">اعملي المحتوى</Link>
        ) : brainCount !== null ? (
          <span className="text-xs text-muted">{`لسه ${Math.max(0, REQUIRED_FIELD_COUNT - brainCount)} حقل قبل ما التشغيل ينفع`}</span>
        ) : null
      }
    >
      {/* Opening this screen from the sidebar carries no project id, and «اللينك ناقص» is a dead end
          for anyone who came from the menu. The list of projects is the way in. */}
      {!projectId && <ProjectPicker />}
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {notice && <p className="mb-4 border border-line px-3 py-2 text-xs text-muted">{notice}</p>}

      {projectId && <BrainEditor projectId={projectId} />}

      <section className="mb-6 border border-line p-4">
        <h2 className="mb-1 text-sm font-semibold">املا البرين من موقع البراند</h2>
        <p className="mb-3 text-xs text-muted">اللينك والمنتج بس. كل قيمة بتتكتب بمصدرها ونص الجملة اللي قالته، واللي مش على الصفحة بيفضل فاضي.</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex-1 text-xs">رابط الموقع
            <input className="mt-1 w-full border border-line px-2 py-1" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xtstores.online" />
          </label>
          <label className="flex-1 text-xs">اسم المنتج
            <input className="mt-1 w-full border border-line px-2 py-1" value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="ساعة T Ultra" />
          </label>
          <button onClick={pull} disabled={busy !== null || (!url && pastedText.trim().length < 40)} className="btn btn-primary">{busy === "pull" ? "بيسحب…" : "اسحب"}</button>
        </div>
        <label className="mt-3 block text-xs">أو الصقي كلام صفحة المنتج هنا (بدل اللينك)
          <textarea
            className="mt-1 w-full border border-line px-2 py-1"
            rows={4}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="اسم المنتج، السعر، العرض، الضمان، الشحن… زي ما هو مكتوب عندك"
          />
        </label>
        {report && (
          <div className="mt-3 text-xs">
            <div className="mb-1 flex flex-wrap gap-3">
              <span>اكتمال البرين من الصفحة: <strong>{report.percent}%</strong></span>
              <span>مقترحات مكتوبة: {report.written}</span>
              <span>اتعمد تلقائيًا (اقتباس حرفي): {report.autoApproved ?? 0}</span>
              <span>مستني مراجعتك: {report.pendingReview ?? 0}</span>
              <span>حقول الصفحة مش بتقولها: {report.missing}</span>
            </div>
            {report.missingFields.length > 0 && (
              <ul className="text-muted">
                {report.missingFields.map((f) => (
                  <li key={f.field}>— {LABELS.get(f.field) ?? f.field}: {f.reason ?? "مش موجود في المصدر"}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="border border-line p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{showAuto ? "المقترحات (مع المعتمد تلقائي)" : "مقترحات محتاجة اعتماد"} ({proposals.length})</h2>
          <div className="flex gap-2">
            <button onClick={() => setShowAuto((v) => !v)} className="btn btn-quiet">{showAuto ? "اعرض المستني بس" : "اعرض المعتمد تلقائي"}</button>
            <button onClick={approveAll} disabled={busy !== null || proposals.filter((p) => p.status === "pending").length === 0} className="btn">اعتمد الكل</button>
              <span className="text-xs text-muted">ده بيعتمد كل المعروض — حتى اللي مصدره مش صفحته (اسم وكيل أو مرحلة)، ويتسجل «بقرار المستخدم».</span>
          </div>
        </div>
        {proposals.length === 0 && <p className="text-xs text-muted">مفيش مقترحات مستنية. اسحب من الموقع الأول.</p>}
        <div className="space-y-3">
          {proposals.map((proposal) => (
            <article key={proposal.id} className="border border-line p-3">
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">{LABELS.get(proposal.field) ?? proposal.field}</h3>
                <span className="text-xs text-muted">{TAG_LABEL[proposal.tag] ?? proposal.tag}</span>
              </div>
              <p className="mb-1 text-sm">{asText(proposal.value)}</p>
              {proposal.source && <p className="mb-2 text-xs text-muted">المصدر: {proposal.source}</p>}
              <div className="flex items-center gap-2">
                {proposal.status === "approved" ? (
                  <span className="text-xs text-muted">معتمد تلقائي — مصدره اقتباس حرفي من الصفحة</span>
                ) : (
                  <>
                    <button onClick={() => approve(proposal)} disabled={busy !== null} className="btn btn-primary">اعتماد</button>
                    <button onClick={() => reject(proposal)} disabled={busy !== null} className="btn btn-quiet">رفض</button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Suspense fallback={<p className="p-6 text-sm text-muted">بيتحمّل…</p>}><BrandBrain /></Suspense></AuthGuard>;
}
