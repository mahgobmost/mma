"use client";
// The project plan, before anything runs.
//
// The owner's spec (AI PLANNING ENGINE): no task is executed immediately, every task first becomes
// a Project Plan. So this screen is the step before /run: the goal in the owner's own words, the
// goal broken into five phases, the knowledge each phase is still missing, and the graph the chain
// will follow. Nothing is filled in for him: an empty goal field stays empty and is named, and a
// brand brain field the project has not filled is listed as missing, never assumed.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { buildPlan, goalFieldLabels, planActuals, planErrors, planMoney, type OrderRow, type Plan, type PlanGoal } from "@/lib/plan/plan";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Select } from "@/components/ui/kit";
import { ProjectPicker } from "@/components/project-picker";
import { StartRun } from "@/components/start-run";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { brainMap, staleAfterApproval } from "@/lib/plan/brain-fingerprint";
import { approvePlan } from "@/lib/plan/approve";

type SavedPlan = { id: string; status: string; goal: Partial<PlanGoal> | null; created_at: string; approved_at: string | null; plan?: { brain_map?: Record<string, string> } | null };

const PRIORITIES: { value: PlanGoal["priority"]; label: string }[] = [
  { value: "low", label: "منخفضة" },
  { value: "normal", label: "عادية" },
  { value: "high", label: "عالية" },
];

const line = { margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 } as const;
const mutedLine = { ...line, color: "var(--text-muted)" } as const;

function PlanPage() {
  const [projectId, setProjectId] = useState("");
  const [product, setProduct] = useState("");
  const [filled, setFilled] = useState<string[]>([]);
  // الحقول وقيمها، عشان نعرف البراند برين اتغيّر بعد الاعتماد ولا لأ.
  const [brainRows, setBrainRows] = useState<Array<{ field: string; value: unknown }>>([]);
  const [saved, setSaved] = useState<SavedPlan | null>(null);
  // The real side of the plan: the orders that actually came in for this project's pages.
  const [orderRows, setOrderRows] = useState<OrderRow[]>([]);
  const [goal, setGoal] = useState<Partial<PlanGoal>>({ priority: "normal" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // «لسه مفيش خطة» قبل القراية حكم على شاشة لسه بتفتح.
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    if (!id) return;
    const sb = supabase();
    const [project, fields, plans] = await Promise.all([
      sb.from("projects").select("id,product_name").eq("id", id).maybeSingle(),
      sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", id).limit(500),
      sb.from("project_plans").select("id,status,goal,plan,created_at,approved_at").eq("project_id", id).order("created_at", { ascending: false }).limit(1),
    ]);
    const first = project.error ?? fields.error ?? plans.error;
    if (first) setError(humanError(first));
    // Orders are the source of truth for what the plan earned. They are attached to the landing
    // pages of this project, so the pages come first and the orders follow them.
    const pages = await sb.from("landing_pages").select("id").eq("project_id", id).is("archived_at", null).limit(500);
    const pageIds = ((pages.data ?? []) as { id: string }[]).map((page) => page.id);
    if (pageIds.length > 0) {
      const orders = await sb
        .from("landing_orders")
        .select("total,quantity,status,spam_at")
        .in("landing_id", pageIds)
        .limit(2000);
      setOrderRows((orders.data ?? []) as OrderRow[]);
    } else {
      setOrderRows([]);
    }
    setProduct((project.data as { product_name?: string } | null)?.product_name ?? "");
    const rows = ((fields.data ?? []) as { section_key: string; field_key: string; value: unknown }[]).map((row) => ({
      field: `${row.section_key}.${row.field_key}`,
      value: row.value,
    }));
    setBrainRows(rows);
    const keys = ((fields.data ?? []) as { field_key: string; value: unknown }[])
      .filter((row) => {
        const v = row.value;
        if (v === null || v === undefined) return false;
        if (typeof v === "string") return v.trim() !== "";
        if (Array.isArray(v)) return v.length > 0;
        if (typeof v === "object") return Object.keys(v as object).length > 0;
        return true;
      })
      .map((row) => row.field_key);
    setFilled([...new Set(keys)]);
    const last = ((plans.data ?? []) as SavedPlan[])[0] ?? null;
    setSaved(last);
    if (last?.goal) setGoal({ priority: "normal", ...last.goal });
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const plan: Plan = useMemo(
    () => buildPlan({ goal, filledKnowledge: filled, status: saved?.status === "approved" ? "approved" : "draft" }),
    [goal, filled, saved],
  );
  const problems = useMemo(() => planErrors(plan), [plan]);
  const money = useMemo(() => planMoney(goal), [goal]);
  const actual = useMemo(() => planActuals(orderRows, goal.unit_cost), [orderRows, goal.unit_cost]);

  const save = async (status: "draft" | "approved") => {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    setNote(null);
    // `finally` مش رفاهية: أي استثناء من الشبكة أو من قراية الجلسة كان بيسيب الزرار «بيحفظ…» للأبد،
    // والضغطة التانية مابتتعملش لأن الزرار مقفول. الشاشة كانت بتحتاج reload عشان ترجع.
    try {
    const sb = supabase();
    const built = buildPlan({ goal, filledKnowledge: filled, status });
    if (status === "approved" && built.missing_goal_fields.length > 0) {
      setBusy(false);
      setError(`مش هينفع نعتمد خطة ناقصة. ناقص: ${built.missing_goal_fields.join(" · ")}`);
      return;
    }
    const project = await sb.from("projects").select("workspace_id,organization_id").eq("id", projectId).maybeSingle();
    if (project.error || !project.data) {
      setBusy(false);
      setError(project.error ? humanError(project.error) : "المشروع مش موجود.");
      return;
    }
    const row = project.data as { workspace_id: string; organization_id: string | null };
    const user = await sb.auth.getUser();
    const planRow = {
      workspace_id: row.workspace_id,
      organization_id: row.organization_id,
      project_id: projectId,
      status,
      goal: built.goal,
      plan: { ...built, brain_map: brainMap(brainRows) },
      missing_goal_fields: built.missing_goal_fields,
      missing_knowledge: built.dependencies.missing_knowledge,
      approved_at: status === "approved" ? new Date().toISOString() : null,
      approved_by: status === "approved" ? user.data.user?.id ?? null : null,
    };
    // `plan` لازم في الـselect: من غيره الصف الراجع من غير بصمة، والمقارنة بتعتبر كل حقل «اتغيّر».
    const columns = "id,status,goal,created_at,approved_at,plan";
    // الاعتماد بيشيل الاعتماد القديم الأول (فيه فهرس بيسمح بواحد معتمد بس للمشروع)، والخطوة دي
    // لوحدها كانت بتقدر تسيب المشروع بلا خطة معتمدة لما الكتابة الجديدة تترفض. الترتيب والترجيع
    // في `approvePlan`: الكتابة تنجح، أو اللي كان معتمد يرجع معتمد.
    if (status === "approved") {
      const outcome = await approvePlan<SavedPlan>({
        demotePrevious: async () => {
          const cleared = await sb.from("project_plans").update({ status: "draft" }).eq("project_id", projectId).eq("status", "approved").select("id");
          if (cleared.error) return { error: humanError(cleared.error) };
          return { error: null, demoted: ((cleared.data ?? []) as { id: string }[]).map((item) => item.id) };
        },
        insert: async () => {
          const inserted = await sb.from("project_plans").insert(planRow).select(columns).maybeSingle();
          return { error: inserted.error ? humanWriteError(inserted.error) : null, row: (inserted.data as SavedPlan | null) ?? null };
        },
        restore: async (ids) => {
          const back = await sb.from("project_plans").update({ status: "approved" }).in("id", ids).select("id");
          if (back.error) return { error: humanError(back.error) };
          if (!((back.data ?? []) as { id: string }[]).length) return { error: "مفيش صف رجع" };
          return { error: null };
        },
      });
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      setSaved(outcome.row);
      setNote("الخطة معتمدة. السلسلة ماشية على الخطة دي.");
      return;
    }
    const insert = await sb.from("project_plans").insert(planRow).select(columns).maybeSingle();
    if (insert.error) {
      setError(humanWriteError(insert.error));
      return;
    }
    // القراءة بعد الكتابة هي الحكم: الكتابة اللي بترجع صفر صفوف (RLS بترفض بلا error) كانت بتخلي
    // الشاشة تقول «الخطة معتمدة» و`project_plans` فاضية — والتشغيل بعدها بيرفض `no_approved_plan`.
    const savedRow = insert.data as SavedPlan | null;
    if (!savedRow?.id) {
      setError("الخطة ماتسجّلتش في القاعدة — مفيش صف رجع. جرّب تاني، ولو اتكرر قولنا الرقم ده.");
      return;
    }
    const confirmed = await sb.from("project_plans").select("id,status").eq("id", savedRow.id).maybeSingle();
    if (confirmed.error || !confirmed.data) {
      setError("القاعدة مارجّعتش الخطة بعد الحفظ — الخطة ماتسجّلتش. جرّب تاني.");
      return;
    }
    setSaved(savedRow);
    setNote("الخطة محفوظة كمسودة.");
    } catch (caught) {
      setError(humanWriteError(caught, "الخطة ماحفظتش — جرّب تاني."));
    } finally {
      setBusy(false);
    }
  };

  const approved = saved?.status === "approved";
  // الخطة المعتمدة اتكتبت على براند برين معيّن. لو الحقول اتغيّرت بعده، التشغيل بيقرا نسخة قديمة —
  // والمستخدم لازم يعرف إن الحل «اعتمد تاني»، مش «جرّب تاني».
  const staleFields = staleAfterApproval(saved, brainRows);
  const stale = staleFields.length > 0;

  return (
    <AuthGuard>
      <Shell title="خطة المشروع">
        <PageHeader
          eyebrow="الخطة"
          title={product ? `خطة ${product}` : "خطة المشروع"}
          description="الخطة بتتكتب قبل أي تشغيل: الهدف بكلامك، تقسيمه لخمس مراحل، اللي ناقص من معرفة، وخريطة التنفيذ. الحقل الفاضي بيفضل فاضي وبيتسجل إنه ناقص — مش بيتخمن."
          actions={
            <>
              {loading ? null : <Badge tone={approved ? "success" : "neutral"}>{approved ? "الخطة معتمدة" : saved ? "مسودة" : "لسه مفيش خطة"}</Badge>}
              {projectId ? (
                <>
                  <Link
                    href={`/outputs/?id=${projectId}`}
                    style={{ display: "inline-flex", alignItems: "center", minHeight: 40, padding: "0 14px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", fontSize: "var(--text-sm)", fontWeight: 600, textDecoration: "none" }}
                  >
                    افتح المخرجات
                  </Link>
                  <Button kind="secondary" onClick={() => void save("draft")} loading={busy}>احفظ مسودة</Button>
                  <Button onClick={() => void save("approved")} loading={busy}>اعتمد الخطة</Button>
                  {/* «اعتماد الخطة» writes the plan, and the run reads it. The button sits next to it so the
                      order is visible: approve, then run. */}
                  <StartRun projectId={projectId} />
                </>
              ) : null}
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}
          {note ? <Banner tone="success">{note}</Banner> : null}
          {stale ? (
            <Banner tone="warning" title="البراند برين اتغير بعد اعتماد الخطة">
              التشغيل بيمشي على الخطة المعتمدة، فالتغيير مش داخل معاه. الحقول اللي اتغيرت: {staleFields.join(" · ")}.
              {/* البانر كان بيقول «اعتمد الخطة تاني» ومفيش زرار جنبه: الزرار فوق في الهيدر، واللي بيقرا
                  التحذير بيدوّر عليه. الزرار هنا بينفّذ اللي البانر بيقوله. */}
              <Button kind="secondary" onClick={() => void save("approved")} loading={busy}>اعتمد الخطة تاني</Button>
            </Banner>
          ) : null}

          {!projectId ? (
            // The picker used to send her to another screen that says something different about the same
            // project — two screens disagreeing, and a person in the middle of them. Choosing happens here.
            <ProjectPicker
              basePath="/plan"
              title="خطة المشروع"
              description="الخطة بتتكتب لمشروع واحد. لو عندك مشروع واحد بنفتحه على طول من غير ما تختاري."
            />
          ) : (
            <>
              <Card
                title="1) الهدف"
                description="الخطة مبنيّة على اللي بتكتبه هنا. الحقل الفاضي بيفضل فاضي، وبيتسجل إنه ناقص."
              >
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", minWidth: 0 }}>
                  {goalFieldLabels().map(({ key, label }) =>
                    key === "priority" ? (
                      <Select
                        key={key}
                        label={label}
                        value={goal.priority ?? "normal"}
                        onChange={(next) => setGoal((current) => ({ ...current, priority: next as PlanGoal["priority"] }))}
                        options={PRIORITIES.map((priority) => ({ value: priority.value, label: priority.label }))}
                      />
                    ) : (
                      <Input
                        key={key}
                        label={label}
                        value={(goal[key] as string | undefined) ?? ""}
                        onChange={(next) => setGoal((current) => ({ ...current, [key]: next }))}
                        placeholder={key === "deadline" ? "2027-03-31" : ""}
                      />
                    ),
                  )}
                </div>
                {plan.missing_goal_fields.length > 0 ? (
                  <div style={{ marginTop: "var(--space-3)" }}>
                    <Banner tone="warning" title="ناقص في الهدف">{plan.missing_goal_fields.join(" · ")}</Banner>
                  </div>
                ) : null}
                <p style={{ ...mutedLine, marginTop: "var(--space-3)" }}>
                  {saved
                    ? `آخر نسخة: ${saved.status === "approved" ? "معتمدة" : "مسودة"} · ${new Date(saved.created_at).toLocaleString("ar-EG-u-nu-latn")}`
                    : "مفيش خطة محفوظة بعد"}
                </p>
              </Card>

              <Card
                title="2) أرقام الخطة"
                description="الإيراد والتكلفة والربح من أرقامك انت. اللي مابتكتبهوش بيفضل فاضي — مفيش رقم بيتخمن من شاشة تانية."
              >
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", minWidth: 0 }}>
                  <Input label="سعر البيع للوحدة (ج.م)" value={goal.price ?? ""} onChange={(next) => setGoal((current) => ({ ...current, price: next }))} placeholder="مثال: 450" />
                  <Input label="تكلفة الوحدة (ج.م)" value={goal.unit_cost ?? ""} onChange={(next) => setGoal((current) => ({ ...current, unit_cost: next }))} placeholder="مثال: 180" />
                  <Input label="عدد الأوردرات المتوقع" value={goal.expected_orders ?? ""} onChange={(next) => setGoal((current) => ({ ...current, expected_orders: next }))} placeholder="مثال: 300" />
                  <Input label="ميزانية الإعلان (ج.م)" value={goal.ad_budget ?? ""} onChange={(next) => setGoal((current) => ({ ...current, ad_budget: next }))} placeholder="مثال: 15000" />
                </div>
                <div style={{ display: "grid", gap: "var(--space-2)", marginTop: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", minWidth: 0 }}>
                  {[
                    { label: "الإيراد", value: money.revenue, tone: "var(--text-primary)" },
                    { label: "تكلفة البضاعة", value: money.goods, tone: "var(--text-secondary)" },
                    { label: "الإعلان", value: money.ads, tone: "var(--text-secondary)" },
                    { label: "الربح", value: money.profit, tone: money.profit !== null && money.profit < 0 ? "var(--danger-line)" : "var(--success)" },
                  ].map((row) => (
                    <div key={row.label} style={{ border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", padding: "var(--space-3)", minWidth: 0 }}>
                      <p style={{ ...mutedLine, margin: 0 }}>{row.label}</p>
                      <p style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: row.tone, fontVariantNumeric: "tabular-nums" }}>
                        {row.value === null ? "—" : `${toArabicDigits(row.value.toLocaleString("en-US", { maximumFractionDigits: 0 }))} ج.م`}
                      </p>
                    </div>
                  ))}
                  <div style={{ border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", padding: "var(--space-3)", minWidth: 0 }}>
                    <p style={{ ...mutedLine, margin: 0 }}>هامش الربح</p>
                    <p style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                      {money.margin === null ? "—" : `${toArabicDigits(String(money.margin))}%`}
                    </p>
                  </div>
                </div>
                {money.missing.length > 0 ? (
                  <p style={{ ...mutedLine, marginTop: "var(--space-3)" }}>{`عشان يطلع الرقم كامل، ناقص: ${money.missing.join(" · ")}`}</p>
                ) : null}

                <div style={{ marginTop: "var(--space-4)", paddingTop: "var(--space-3)", borderTop: "1px solid var(--border-hair)", minWidth: 0 }}>
                  <p style={{ ...mutedLine, margin: 0 }}>{"الفعلي من أوردرات المشروع — من نفس جداول الأوردرات، مش تقدير"}</p>
                  <div style={{ display: "grid", gap: "var(--space-2)", marginTop: "var(--space-2)", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", minWidth: 0 }}>
                    {[
                      { label: "أوردرات محسوبة", text: toArabicDigits(String(actual.orders)) },
                      { label: "قطع مبيعة", text: toArabicDigits(String(actual.units)) },
                      { label: "إيراد فعلي", text: `${toArabicDigits(actual.revenue.toLocaleString("en-US", { maximumFractionDigits: 0 }))} ج.م` },
                      { label: "تكلفة فعلية", text: actual.cost === null ? "—" : `${toArabicDigits(actual.cost.toLocaleString("en-US", { maximumFractionDigits: 0 }))} ج.م` },
                      { label: "ربح فعلي", text: actual.profit === null ? "—" : `${toArabicDigits(actual.profit.toLocaleString("en-US", { maximumFractionDigits: 0 }))} ج.م` },
                    ].map((row) => (
                      <div key={row.label} style={{ minWidth: 0 }}>
                        <p style={{ ...mutedLine, margin: 0 }}>{row.label}</p>
                        <p style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{row.text}</p>
                      </div>
                    ))}
                  </div>
                  <p style={{ ...mutedLine, marginTop: "var(--space-2)" }}>
                    {actual.orders === 0 && actual.dropped === 0
                      ? "لسه مفيش أوردرات على صفحات المشروع. الأرقام دي هتتعبى لوحدها أول ما أوردر يدخل."
                      : `التكلفة محسوبة بتكلفة الوحدة اللي كتبتها فوق${actual.cost === null ? " — اكتبها عشان يطلع الربح" : ""}${actual.dropped > 0 ? ` · ${toArabicDigits(String(actual.dropped))} أوردر مش محسوب (ملغي أو سبام)` : ""}`}
                  </p>
                </div>
              </Card>

              <Card title="3) تقسيم الهدف" description="خمس مراحل، وكل مرحلة بتقول إيه اللي محتاجاه من البراند برين قبل ما تشتغل.">
                <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {plan.phases.map((phase, index) => (
                    <div key={phase.key} style={{ display: "grid", gap: 6, border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", padding: "var(--space-3) var(--space-4)", minWidth: 0 }}>
                      <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>
                          {`${toArabicDigits(String(index + 1))}. ${phase.title}`}
                        </strong>
                        <Badge tone="neutral">{`${toArabicDigits(String(phase.stages.length))} مرحلة`}</Badge>
                      </div>
                      <p style={line}>{phase.titles.join(" · ")}</p>
                      {phase.blocked_by.length > 0 ? (
                        <p style={{ ...line, color: "var(--warning)" }}>{`محتاج من البراند برين: ${phase.blocked_by.join(" · ")}`}</p>
                      ) : (
                        <p style={{ ...line, color: "var(--success)" }}>كل اللي محتاجه موجود في البراند برين.</p>
                      )}
                    </div>
                  ))}
                </div>
              </Card>

              <Card title="3) التبعيات" description="مين بيعمل إيه، وإيه اللي برّه النظام، وفين محتاج موافقة بشرية.">
                <div style={{ display: "grid", gap: 6 }}>
                  <p style={line}>
                    {`الوكلاء: ${toArabicDigits(String(plan.dependencies.agents.length))} · مصادر شغالة: ${plan.dependencies.apis.length ? plan.dependencies.apis.join(" · ") : "مفيش مصادر خارجية متصلة"} · ملفات: ${plan.dependencies.files.length ? toArabicDigits(String(plan.dependencies.files.length)) : "مفيش"}`}
                  </p>
                  <p style={line}>
                    {`موافقات بشرية عند: ${plan.dependencies.approvals.length ? plan.dependencies.approvals.join(" · ") : "مفيش"}`}
                  </p>
                  <p style={line}>
                    {`معرفة ناقصة في البراند برين (${toArabicDigits(String(plan.dependencies.missing_knowledge.length))}): ${plan.dependencies.missing_knowledge.length ? plan.dependencies.missing_knowledge.join(" · ") : "مفيش"}`}
                  </p>
                </div>
              </Card>

              <Card title="4) خريطة التنفيذ" description="الترتيب اللي السلسلة هتمشي عليه، والمراحل اللي تنفع تشتغل مع بعض.">
                <div style={{ display: "grid", gap: 6 }}>
                  <p style={line}>
                    {`المسار الحرج (${toArabicDigits(String(plan.graph.critical_path.length))} مرحلة): ${plan.graph.critical_path.join(" ← ")}`}
                  </p>
                  <p style={line}>
                    {`مراحل تنفع تشتغل مع بعض: ${plan.graph.parallel.length ? plan.graph.parallel.map((group) => `[${group.join(" · ")}]`).join("  ") : "مفيش"}`}
                  </p>
                  {problems.length > 0 ? <Banner tone="error" title="مشاكل في الخطة">{problems.join(" · ")}</Banner> : null}
                </div>
              </Card>
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <PlanPage />
    </AuthGuard>
  );
}
