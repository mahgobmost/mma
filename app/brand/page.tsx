"use client";
// Filling the brain, and approving what was filled.
//
// Two halves on one page, in the order a person works: pull the page, then read what came
// back. Every proposal shows its value, its tag and the sentence it came from — a value
// nobody can trace is a value nobody can approve. Approving writes through `bb_write()`, the
// one sanctioned path, so the brain keeps its versions and its permission checks.
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { REQUIRED_FIELDS, REQUIRED_FIELD_COUNT } from "@/lib/brand/required-fields";
import { splitFields } from "@/lib/brand/approval";
import { BRAND_BRAIN_SECTIONS } from "@/lib/brand-brain/catalog";
import { BrainEditor } from "@/components/brain-editor";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Textarea } from "@/components/ui/kit";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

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

/** A stored or typed address is only a website when it can actually be opened. */
function validUrl(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const parsed = new URL(withScheme);
    if (!parsed.hostname.includes(".") || /\s/.test(parsed.hostname)) return null;
    return withScheme;
  } catch {
    return null;
  }
}

const LABELS = new Map(BRAND_BRAIN_SECTIONS.flatMap((s) => s.fields.map((f) => [`${s.key}.${f.key}`, `${s.label} · ${f.label}`])));

const TAG_LABEL: Record<string, string> = { FACT: "حقيقة من الصفحة", INFERENCE: "استنتاج", ASSUMPTION: "افتراض" };
const TAG_TONE: Record<string, "success" | "warning" | "neutral"> = { FACT: "success", INFERENCE: "warning", ASSUMPTION: "neutral" };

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
  const router = useRouter();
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
      if (read.error) setError(humanError(read.error));
      const list = (read.data ?? []) as PickerProject[];
      setRows(list);
      // One project is not a question. The brand brain opens on it instead of asking which one.
      const only = list.length === 1 ? list[0] : undefined;
      if (only) router.replace(`/brand/?id=${only.id}`);
    })();
  }, []);

  return (
    <Card title="اختاري المشروع" description="البراند برين بيتكتب لمشروع واحد: المنتج اللي بتسوّقي له.">
      {error && <Banner tone="error">{error}</Banner>}
      {rows === null && <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بيقرا المشاريع…</p>}
      {rows !== null && rows.length === 0 && !error && (
        <EmptyState
          art="generic"
          title="مفيش مشروع لسه"
          description="البراند برين بيتكتب لمنتج واحد. اعملي أول مشروع وبعدها ارجعي هنا."
          action={<Button onClick={() => router.push("/projects/new")}>اعملي أول مشروع</Button>}
        />
      )}
      {rows !== null && rows.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => router.push(`/brand/?id=${row.id}`)}
              style={{
                display: "flex",
                gap: 10,
                alignItems: "baseline",
                justifyContent: "space-between",
                textAlign: "start",
                background: "var(--surface-card)",
                border: "1px solid var(--border-hair)",
                borderRadius: "var(--radius-field)",
                padding: "11px 14px",
                minWidth: 0,
                cursor: "pointer",
                fontFamily: "var(--font-body)",
              }}
            >
              <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{row.product_name}</strong>
              {row.website ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{row.website}</span> : null}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

function BrandBrain() {
  const params = useSearchParams();
  // The link to the next stage appears when the brain can actually run, not before: a button that
  // opens a screen saying "nothing here yet" is worse than no button.
  const [brainCount, setBrainCount] = useState<number | null>(null);
  const [missingRequired, setMissingRequired] = useState<string[]>([]);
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
  const [pullLine, setPullLine] = useState<string | null>(null);
  const [pullTone, setPullTone] = useState<"ok" | "bad">("ok");
  const router = useRouter();

  const load = useCallback(async () => {
    if (!projectId) return;
    const sb = supabase();
    const [pRes, propRes] = await Promise.all([
      sb.from("projects").select("id,product_name,website").eq("id", projectId).maybeSingle(),
      sb.from("brand_brain_proposals").select("id,field,value,tag,source,rationale,status").eq("project_id", projectId).in("status", showAuto ? ["pending", "approved"] : ["pending"]).order("proposed_at", { ascending: false }).limit(200),
    ]);
    if (pRes.error) setError(humanError(pRes.error));
    else {
      setProject(pRes.data as Project);
      // A website column holding a page title (or any non-address) used to be copied straight into the
      // field, and every pull after that answered «الموقع رجّع 530». Only a real address pre-fills.
      setUrl((current) => current || validUrl(String(pRes.data?.website ?? "")) || "");
      setProductName((current) => current || String(pRes.data?.product_name ?? ""));
    }
    if (propRes.error) setError(humanError(propRes.error));
    else setProposals((propRes.data ?? []) as Proposal[]);
  }, [projectId, showAuto]);

  // The count that decides whether the run can start. It used to be read once, on mount, so approving
  // fields never moved it: the screen kept saying «لسه 14 حقل» after the fields were written.
  const refreshCount = useCallback(async () => {
    if (!projectId) return;
    const [total, filled] = await Promise.all([
      supabase()
        .from("brand_brain_fields")
        .select("id", { count: "exact", head: true })
        .eq("project_id", projectId)
        .is("deleted_at", null),
      supabase()
        .from("brand_brain_fields")
        .select("section_key,field_key,value")
        .eq("project_id", projectId)
        .is("deleted_at", null),
    ]);
    setBrainCount(total.count ?? 0);
    const present = new Set(
      ((filled.data ?? []) as { section_key: string; field_key: string; value: unknown }[])
        .filter((row) => row.value !== null && String(row.value ?? "").trim() !== "" && String(row.value) !== "[]" && String(row.value) !== "{}")
        .map((row) => `${row.section_key}.${row.field_key}`),
    );
    setMissingRequired(REQUIRED_FIELDS.filter((item) => !present.has(item.field)).map((item) => item.label));
  }, [projectId]);

  useEffect(() => { void refreshCount(); }, [refreshCount]);

  useEffect(() => {
    const onFocus = () => void refreshCount();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshCount]);

  useEffect(() => { void load(); }, [load]);

  async function pull() {
    setError(null); setNotice(null); setReport(null); setPullLine(null); setPullTone("ok");
    if (!projectId) {
      const line = "اختاري المشروع الأول — البراند برين بيتكتب لمشروع واحد.";
      setPullTone("bad"); setPullLine(line); setError(line);
      return;
    }
    // Text in the box is the merchant's answer, even when it is short: falling back to the project's
    // pre-filled website then answered «الموقع رجّع 530» for the word «سيروم», which is a reply about
    // a page she never asked to read. Short text gets a short answer about the text.
    const typed = pastedText.trim();
    if (typed.length > 0 && typed.length < 40) {
      const line = `النص اللي لصقته ${typed.length} حرف — قصير على السحب. الصقي كلام الصفحة كامل (40 حرف على الأقل)، أو امسحي النص واستخدمي لينك الموقع.`;
      setPullTone("bad"); setPullLine(line); setError(line);
      return;
    }
    if (!url.trim() && typed.length === 0) {
      const line = "مفيش لينك ولا نص. حطي لينك صفحة المنتج، أو الصقي كلام الصفحة (40 حرف على الأقل).";
      setPullTone("bad"); setPullLine(line); setError(line);
      return;
    }
    setBusy("pull");
    try {
      const sb = supabase();
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      // One source, the one she used. The website field is pre-filled from the project, so sending both
      // meant a pasted page was ignored and the route went off to fetch the project's old URL — which
      // answered 530 and left the pull looking broken. Text wins when there is text.
      const hasText = pastedText.trim().length >= 40;
    if (!hasText && url.trim()) {
      const clean = validUrl(url);
      if (!clean) {
        const line = "الرابط مش صالح — لازم يبدأ بـ https:// ويكون فيه نطاق، زي https://example.com.";
        setPullTone("bad"); setPullLine(line); setError(line);
        return;
      }
      setUrl(clean);
    }
      const res = await fetch("/api/brand/autofill", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          projectId,
          url: hasText ? undefined : url.trim() || undefined,
          text: hasText ? pastedText.trim() : undefined,
          productName,
        }),
      });
      const body = (await res.json()) as FillReport & { ok?: boolean; message?: string };
      if (!res.ok || !body.ok) {
        const line = body.message ?? `السحب فشل (${res.status}).`;
        setPullTone("bad"); setPullLine(line); setError(line);
        return;
      }
      setReport(body);
      if (!body.written) {
        // Zero written is not a success to report as one. It says what came back and what to do.
        const line = body.missing
          ? `المصدر اتقرا، بس مفيش حقل اتأكد منه: ${body.missing} حقل المصدر مش بيقولهم. جرّبي لينك صفحة المنتج كامل، أو الصقي كلام أطول فيه السعر والشحن والضمان.`
          : "مفيش حاجة اتسحبت من المصدر ده. جرّبي لينك صفحة المنتج، أو الصقي كلام الصفحة كامل.";
        setPullTone("bad"); setPullLine(line); setError(line);
        await load();
        return;
      }
      setPullTone("ok");
      // The same numbers the list shows: what is waiting for her, and what went in by the page-quote
      // rule. The line used to say «اتسحب 9» beside a list of 1, which read as a miscount.
      setPullLine(
        `اتسحب ${body.written} مقترح: ${body.pendingReview ?? 0} مستني اعتمادك تحت، و${body.autoApproved ?? 0} اتعمد تلقائيًا (اقتباس حرفي من المصدر). ${body.missing} حقل المصدر مش بيقوله.`,
      );
      setNotice(
        body.fromPastedText
          ? `اتسحب من النص اللي لصقته ${body.written} مقترح. ${body.missing} حقل النص مش بيقوله — مكتوبين تحت.`
          : `اتسحب من الصفحة ${body.written} مقترح. ${body.missing} حقل الصفحة مش بتقوله — مكتوبين تحت.`,
      );
      await load();
      void refreshCount();
    } catch (failure) {
      // A thrown fetch (offline, HTML error page, timeout) used to leave the form exactly as it was,
      // with no line anywhere: it read as «the button does nothing». It says what happened instead.
      const line = failure instanceof Error ? `السحب فشل: ${failure.message}` : "السحب فشل — مفيش رد من السيرفر.";
      setPullTone("bad"); setPullLine(line); setError(line);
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
      if (writeError) { setError(humanWriteError(writeError, "مقدرناش نكتب الحقل.")); return; }
      const { error: statusError } = await sb.from("brand_brain_proposals").update({ status: "approved" }).eq("id", proposal.id);
      if (statusError) setError(humanError(statusError));
      setProposals((current) => current.filter((p) => p.id !== proposal.id));
      void refreshCount();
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
    void refreshCount();
    setNotice(`اتعمد ${pending.length} مقترح: ${auto.length} بقاعدة «مصدره صفحته» و${pending.length - auto.length} بقرارك انت (مصدرهم مش الصفحة).`);
  }

  async function reject(proposal: Proposal) {
    setBusy(proposal.id);
    const sb = supabase();
    await sb.from("brand_brain_proposals").update({ status: "rejected" }).eq("id", proposal.id);
    setProposals((current) => current.filter((p) => p.id !== proposal.id));
    setBusy(null);
  }

  const pendingCount = proposals.filter((p) => p.status === "pending").length;
  const title = project ? `البراند برين — ${project.product_name}` : "البراند برين";

  return (
    <Shell title={title}>
      <PageHeader
        eyebrow="البراند"
        title={title}
        description="اسحبي صفحة المنتج، وبعدها راجعي كل قيمة قبل ما تدخل البرين: القيمة، ومصدرها، والجملة اللي قالته."
        actions={
          brainCount !== null && brainCount >= REQUIRED_FIELD_COUNT ? (
            <Button onClick={() => router.push(`/run/?id=${projectId}`)}>اعملي المحتوى</Button>
          ) : brainCount !== null ? (
            <span
              style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", minWidth: 0, lineHeight: 1.7 }}
              title={missingRequired.length ? `الناقص: ${missingRequired.join(" · ")}` : undefined}
            >
              {missingRequired.length
                ? `لسه ${missingRequired.length} حقل قبل ما التشغيل ينفع: ${missingRequired.slice(0, 4).join(" · ")}${missingRequired.length > 4 ? ` و${missingRequired.length - 4} كمان` : ""}`
                : "البرين كامل — التشغيل ينفع يبدأ"}
            </span>
          ) : null
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
        {/* Opening this screen from the sidebar carries no project id, and «اللينك ناقص» is a dead end
            for anyone who came from the menu. The list of projects is the way in. */}
        {!projectId && <ProjectPicker />}
        {error && <Banner tone="error" title="حصلت مشكلة">{error}</Banner>}
        {notice && <Banner tone="info">{notice}</Banner>}

        {projectId && <BrainEditor projectId={projectId} />}

        <Card
          title="املا البرين من موقع البراند"
          description="اللينك والمنتج بس. كل قيمة بتتكتب بمصدرها ونص الجملة اللي قالته، واللي مش على الصفحة بيفضل فاضي."
        >
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(0, 1fr))", gap: 12 }}>
              <Input label="رابط الموقع" value={url} onChange={setUrl} placeholder="رابط موقع منتجك" inputMode="text" />
              <Input label="اسم المنتج" value={productName} onChange={setProductName} placeholder="اسم المنتج" />
            </div>
            <Textarea
              label="أو الصقي كلام صفحة المنتج هنا (بدل اللينك)"
              value={pastedText}
              onChange={setPastedText}
              rows={4}
              help="اسم المنتج، السعر، العرض، الضمان، الشحن… زي ما هو مكتوب عندك"
            />
            <div style={{ display: "flex", justifyContent: "flex-start", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
              {/* A disabled button that says nothing is why «اسحب» looked dead: with a short paste the
                  control was off and no line explained it. It is always pressable, and it answers. */}
              <Button onClick={pull} loading={busy === "pull"} disabled={busy !== null}>
                {busy === "pull" ? "بيسحب…" : "اسحب"}
              </Button>
              {/* The answer sits next to the button that asked: the page-level banner is above the hero,
                  where a person watching the button never looks. */}
              {pullLine ? (
                <span
                  role="status"
                  style={{
                    fontSize: "var(--text-13)",
                    color: pullTone === "bad" ? "var(--destructive)" : "var(--success)",
                    background: pullTone === "bad" ? "var(--danger-soft)" : "var(--success-soft)",
                    border: `1px solid ${pullTone === "bad" ? "var(--danger-line)" : "var(--success-line)"}`,
                    borderRadius: "var(--radius-field)",
                    padding: "7px 10px",
                    minWidth: 0,
                    overflowWrap: "anywhere",
                  }}
                >
                  {pullLine}
                </span>
              ) : null}
            </div>
            {report && (
              <div style={{ display: "grid", gap: 8, padding: "12px 14px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", border: "1px solid var(--border-hair)" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                  <span>اكتمال البرين من الصفحة: <strong style={{ color: "var(--text-primary)" }}>{report.percent}%</strong></span>
                  <span>مقترحات مكتوبة: <strong style={{ color: "var(--text-primary)" }}>{report.written}</strong></span>
                  <span>اتعمد تلقائيًا (اقتباس حرفي): <strong style={{ color: "var(--text-primary)" }}>{report.autoApproved ?? 0}</strong></span>
                  <span>مستني مراجعتك: <strong style={{ color: "var(--text-primary)" }}>{report.pendingReview ?? 0}</strong></span>
                  <span>حقول الصفحة مش بتقولها: <strong style={{ color: "var(--text-primary)" }}>{report.missing}</strong></span>
                </div>
                {report.missingFields.length > 0 && (
                  <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.9 }}>
                    {report.missingFields.map((f) => (
                      <li key={f.field}>{LABELS.get(f.field) ?? f.field}: {f.reason ?? "مش موجود في المصدر"}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </Card>

        <Card
          title={showAuto ? `المقترحات (مع المعتمد تلقائي) · ${proposals.length}` : `مقترحات محتاجة اعتماد · ${proposals.length}`}
          actions={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Button kind="secondary" size="sm" onClick={() => setShowAuto((v) => !v)}>{showAuto ? "اعرض المستني بس" : "اعرض المعتمد تلقائي"}</Button>
              <Button kind="secondary" size="sm" onClick={approveAll} loading={busy === "all"} disabled={busy !== null || pendingCount === 0}>اعتمد الكل</Button>
            </div>
          }
        >
          <div style={{ display: "grid", gap: 10 }}>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
              «اعتمد الكل» بيعتمد كل المعروض — حتى اللي مصدره مش صفحته (اسم وكيل أو مرحلة)، ويتسجل «بقرار المستخدم».
            </span>
            {proposals.length === 0 && (
              <EmptyState
                art="generic"
                title="مفيش مقترحات مستنية"
                description="اسحبي من صفحة البراند فوق، وكل قيمة هتظهر هنا بمصدرها ومستنية اعتمادك."
              />
            )}
            {proposals.map((proposal) => (
              <article
                key={proposal.id}
                style={{
                  display: "grid",
                  gap: 6,
                  padding: "12px 14px",
                  borderRadius: "var(--radius-field)",
                  background: "var(--surface-sunken)",
                  border: "1px solid var(--border-hair)",
                  minWidth: 0,
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: "var(--text-13)", fontWeight: 700, color: "var(--text-primary)", minWidth: 0 }}>{LABELS.get(proposal.field) ?? proposal.field}</h3>
                  <Badge tone={TAG_TONE[proposal.tag] ?? "neutral"}>{TAG_LABEL[proposal.tag] ?? proposal.tag}</Badge>
                </div>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--text-primary)", lineHeight: 1.8 }}>{asText(proposal.value)}</p>
                {proposal.source && <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>المصدر: {proposal.source}</p>}
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  {proposal.status === "approved" ? (
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>معتمد تلقائي — مصدره اقتباس حرفي من الصفحة</span>
                  ) : (
                    <>
                      <Button size="sm" onClick={() => approve(proposal)} loading={busy === proposal.id} disabled={busy !== null}>اعتماد</Button>
                      <Button kind="secondary" size="sm" onClick={() => reject(proposal)} disabled={busy !== null}>رفض</Button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        </Card>
      </div>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <Suspense fallback={<p style={{ padding: 24, fontSize: "var(--text-sm)", color: "var(--text-muted)" }}>بيتحمّل…</p>}>
        <BrandBrain />
      </Suspense>
    </AuthGuard>
  );
}
