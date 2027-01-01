"use client";
// Onboarding: the five steps from an empty workspace to a run that produced something, each one
// checked against the rows that prove it — not against a checkbox the person ticked.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { ALL_FIELDS } from "@/lib/brand-brain/catalog";
import { Badge, Banner, Card, PageHeader, Skeleton } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { EMPTY_STORE_PATH, readStorePath, storePathDone, storeSteps } from "@/lib/onboarding/store-path";
import { workspaceProgress } from "@/lib/onboarding/progress";

type Step = { key: string; title: string; done: boolean; detail: string; href: string };

/** One list, drawn the same way for both paths: the store's four and the brand's five. */
function Steps({ steps, percent }: { steps: Step[]; percent: number }) {
  return (
    <>
      <div style={{ display: "grid", gap: 2, height: 6, borderRadius: 999, background: "var(--surface-sunken)", overflow: "hidden", marginBottom: "var(--space-4)" }}>
        <span style={{ display: "block", width: `${percent}%`, background: "var(--accent-solid)", borderRadius: 999, transition: "width 240ms ease" }} />
      </div>
      <ol style={{ display: "grid", gap: 0, listStyle: "none", padding: 0, margin: 0 }}>
        {steps.map((step, index) => (
          <li
            key={step.key}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
              alignItems: "center",
              flexWrap: "wrap",
              borderTop: index === 0 ? "none" : "1px solid var(--border-hair)",
              padding: "12px 0",
            }}
          >
            <div style={{ display: "grid", gap: 3, minWidth: 0, flex: "1 1 200px" }}>
              <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>
                {`${toArabicDigits(String(index + 1))}. ${step.title}`}
              </strong>
              <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{step.detail}</span>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <Badge tone={step.done ? "success" : "warning"}>{step.done ? "خلص" : "مستني"}</Badge>
              <Link
                href={step.href}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  minHeight: 32,
                  padding: "6px 12px",
                  borderRadius: "var(--radius-field)",
                  border: "1px solid var(--border-default)",
                  background: "var(--surface-card)",
                  color: "var(--text-primary)",
                  fontSize: "var(--text-13)",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                افتح
              </Link>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function OnboardingPage() {
  const [state, setState] = useState<{ projects: number; filled: number; totalFields: number; plan: boolean; runs: number; outputs: number; projectId: string | null }>({
    projects: 0,
    filled: 0,
    totalFields: ALL_FIELDS.length,
    plan: false,
    runs: 0,
    outputs: 0,
    projectId: null,
  });
  const [error, setError] = useState<string | null>(null);
  // All-zero steps before the read lands read as «you have done nothing», which is not true yet.
  const [loading, setLoading] = useState(true);
  // The shop comes first: it is the first thing a merchant can show someone.
  const [storePath, setStorePath] = useState(EMPTY_STORE_PATH);

  const load = useCallback(async () => {
    const sb = supabase();
    const workspace = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    // A failed read is not «you have done nothing»: the screen used to paint «٠ من ٩» over an error and the
    // merchant read it as her own empty account. Say what happened instead of counting zeros.
    if (workspace.error || !workspace.id) {
      setError(
        workspace.error
          ? humanError({ message: workspace.error }, "مقدرناش نقرا مساحة العمل — حدّث الصفحة وجرّب تاني.")
          : "حسابك مش مربوط بمساحة عمل — اعمل مساحة من الإعدادات الأول.",
      );
      setLoading(false);
      return;
    }
    // One workspace, and every number below is read inside it. Measured on an account with two workspaces:
    // the store's steps changed with the switcher and the brand's did not — «٦ مشروع» and «٢٥ مخرج» in both
    // — and the «افتح» button opened a project that belongs to the other workspace, so the next write there
    // would have landed in the wrong one.
    const ws = workspace.id;
    const shop = await readStorePath(sb, ws);
    setStorePath(shop.path);
    const projects = await sb.from("projects").select("id,product_name").eq("workspace_id", ws).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (projects.error) {
      setError(humanError(projects.error));
      return;
    }
    const projectId = (projects.data as { id: string } | null)?.id ?? null;
    // The number of fields this product has is the number the brand page shows, and that page counts the
    // database (`brand_brain_sections` + `brand_brain_field_defs`). The onboarding counted the code catalog
    // instead — 71 — while the page counted 96, so the same screen said «0 من 71» and «96 حقل» at once.
    const [fields, plan, runs, outputs, count, defs] = await Promise.all([
      projectId ? sb.from("brand_brain_fields").select("field_key,value").eq("project_id", projectId).limit(500) : Promise.resolve({ data: [], error: null }),
      projectId ? sb.from("project_plans").select("status").eq("project_id", projectId).eq("status", "approved").limit(1) : Promise.resolve({ data: [], error: null }),
      // تشغيلة ناجحة، مش صف تشغيلة: تشغيلتين فشلتا عند أول وكيل كانوا بيقفلوا الخطوة «خلص» على شاشة
      // مافيهاش مخرج واحد. و`status = done` هي الحالة اللي `/api/runs` بيكتبها بعد آخر مرحلة.
      projectId
        ? sb.from("runs").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", "done")
        : Promise.resolve({ count: 0, error: null }),
      // مخرج فعلي للمشروع ده: `stage_outputs` بصف لكل مرحلة خلصت، مش `run_stages` (الصف بيتكتب قبل
      // المرحلة، فوجوده مش دليل إن فيه مخرج).
      projectId
        ? sb.from("stage_outputs").select("id", { count: "exact", head: true }).eq("project_id", projectId)
        : Promise.resolve({ count: 0, error: null }),
      sb.from("projects").select("id", { count: "exact", head: true }).eq("workspace_id", ws),
      // Last in the list, last in the destructuring: the same read `/project` makes for its own counter.
      sb.from("brand_brain_field_defs").select("field_key", { count: "exact", head: true }),
    ]);
    const totalFields = (defs as { count?: number | null } | null)?.count ?? ALL_FIELDS.length;
    const filled = ((fields as { data: { field_key: string; value: unknown }[] | null }).data ?? []).filter((row) => {
      const value = row.value;
      if (value === null || value === undefined) return false;
      if (typeof value === "string") return value.trim() !== "";
      if (Array.isArray(value)) return value.length > 0;
      return true;
    }).length;
    setLoading(false);
    setState({
      projects: count.count ?? 0,
      filled,
      totalFields,
      plan: ((plan as { data: unknown[] | null }).data ?? []).length > 0,
      runs: runs.count ?? 0,
      outputs: outputs.count ?? 0,
      projectId,
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // مخرج من تشغيلة موقوفة مش إنجاز، والجملة بتقول كده بدل ما تعدّ الصفوف.
  const outputsDetail =
    state.runs > 0 ? `${state.outputs} مخرج مرحلـة` : state.outputs > 0 ? "فيه مخرج من تشغيلة موقوفة — التشغيلة لسه ماخلصتش" : "مفيش مخرجات لسه";

  const steps = useMemo<Step[]>(() => {
    const q = state.projectId ? `?id=${state.projectId}` : "";
    return [
      { key: "project", title: "أنشئ مشروع", done: state.projects > 0, detail: state.projects > 0 ? `${state.projects} مشروع` : "مفيش مشروع لسه", href: "/projects" },
      { key: "brain", title: "املأ البراند برين", done: state.filled >= 20, detail: `${state.filled} من ${state.totalFields} حقل`, href: `/project${q}` },
      { key: "plan", title: "اعتمد خطة المشروع", done: state.plan, detail: state.plan ? "فيه خطة معتمدة" : "مفيش خطة معتمدة", href: `/plan/${q}` },
      // «شغّل المشروع» خطوة في حد ذاتها: العنوان كان بيعدّها والقايمة مكنتش فيها، والتشغيل مكانش ليه باب
      // أصلاً. بقى له باب (`/api/runs`) وزرار على الخطة، فالخطوة بتعدّ تشغيلة حقيقية — مش علامة اتأشرت.
      {
        key: "run",
        title: "شغّل المشروع",
        done: state.runs > 0,
        detail: state.runs > 0 ? `${state.runs} تشغيلة كاملة` : "لسه ماتشغّلش لتشغيلة كاملة",
        href: `/plan${q}`,
      },
      // الخطوة بتقفل على **نتيجة ناجحة** مش على صف موجود: مخرج من تشغيلة موقوفة كان بيقفل الخطوة وهي
      // واقفة في نصها، والتاجر يقرا «خلص» على شغل ماخلصش.
      {
        key: "outputs",
        title: "المخرجات",
        done: state.outputs > 0 && state.runs > 0,
        detail: outputsDetail,
        href: `/outputs/${q}`,
      },
    ];
  }, [state]);

  const shopSteps = useMemo(() => storeSteps(storePath), [storePath]);
  const shopDone = storePathDone(storePath);
  // One place computes the numbers: the overall figure counts both journeys, and each section shows its own
  // group from the same call. The screen used to say «1 من 5 · 20%» at the top and «3 من 4» two inches lower.
  const progress = useMemo(() => workspaceProgress(steps, shopSteps), [steps, shopSteps]);
  const done = progress.build.done;
  const percent = progress.build.percent;
  const shopPercent = progress.shop.percent;
  const overall = progress.overall;
  const brandDone = done === steps.length;

  return (
    <AuthGuard>
      <Shell title="البداية">
        <PageHeader
          eyebrow="البداية"
          title="من مساحة فاضية لأول مخرج"
          // The number is the list, not a word someone typed: the title spelled the count out in words
          // beside it said «1 من 9 خطوة». Both now come from the same two lists.
          description={`${toArabicDigits(String(overall.total))} خطوات من غير مشروع لأول مخرج. كل خطوة بتتحقق من صفوف حقيقية في القاعدة، مش من علامة اتأشرت.`}
          actions={
            <>
              {loading ? null : (
                <Badge tone={overall.done === overall.total ? "success" : "neutral"}>
                  {`${toArabicDigits(String(overall.done))} من ${toArabicDigits(String(overall.total))} خطوة — المنتج والمتجر`}
                </Badge>
              )}
              {loading ? null : <Badge tone={overall.percent >= 60 ? "info" : "neutral"}>{`${toArabicDigits(String(overall.percent))}%`}</Badge>}
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          {loading ? (
            <Card>
              <Skeleton width="40%" height={14} />
              <div style={{ height: 10 }} />
              <Skeleton height={180} />
            </Card>
          ) : (
          <>
          {shopDone ? null : (
          <Card title="جهّز متجرك" description={`${toArabicDigits(String(shopSteps.length))} خطوات لحد أول أوردر حقيقي — المتجر، المنتج، الشحن، الثيم، والأوردر.`}>
            <Steps steps={shopSteps} percent={shopPercent} />
          </Card>
          )}
          {brandDone ? null : (
          <Card title="جهّز البراند" description="الترتيب هو الترتيب: مشروع، برين، خطة، تشغيل، مخرجات.">
            <Steps steps={steps} percent={percent} />
          </Card>
          )}
          {shopDone && brandDone ? (
            <Card>
              <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.9 }}>
                المتجر جاهز والبراند متظبط — مفيش خطوات مستنية. شوف الأوردرات من «الطلبات».
              </p>
            </Card>
          ) : null}
          </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <OnboardingPage />;
}
