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
import { ProjectPicker } from "@/components/project-picker";
import { supabase } from "@/lib/supabase";
import { buildPlan, goalFieldLabels, planErrors, type Plan, type PlanGoal } from "@/lib/plan/plan";

type SavedPlan = { id: string; status: string; goal: Partial<PlanGoal> | null; created_at: string; approved_at: string | null };

const PRIORITIES: { value: PlanGoal["priority"]; label: string }[] = [
  { value: "low", label: "منخفضة" },
  { value: "normal", label: "عادية" },
  { value: "high", label: "عالية" },
];

function PlanPage() {
  const [projectId, setProjectId] = useState("");
  const [product, setProduct] = useState("");
  const [filled, setFilled] = useState<string[]>([]);
  const [saved, setSaved] = useState<SavedPlan | null>(null);
  const [goal, setGoal] = useState<Partial<PlanGoal>>({ priority: "normal" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    if (!id) return;
    const sb = supabase();
    const [project, fields, plans] = await Promise.all([
      sb.from("projects").select("id,product_name").eq("id", id).maybeSingle(),
      sb.from("brand_brain_fields").select("field_key,value").eq("project_id", id).limit(500),
      sb.from("project_plans").select("id,status,goal,created_at,approved_at").eq("project_id", id).order("created_at", { ascending: false }).limit(1),
    ]);
    const first = project.error ?? fields.error ?? plans.error;
    if (first) setError(first.message);
    setProduct((project.data as { product_name?: string } | null)?.product_name ?? "");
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
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const plan: Plan = useMemo(
    () => buildPlan({ goal, filledKnowledge: filled, status: saved?.status === "approved" ? "approved" : "draft" }),
    [goal, filled, saved],
  );
  const problems = useMemo(() => planErrors(plan), [plan]);

  const save = async (status: "draft" | "approved") => {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    setNote(null);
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
      setError(project.error?.message ?? "المشروع مش موجود.");
      return;
    }
    const row = project.data as { workspace_id: string; organization_id: string | null };
    // Approving supersedes the earlier approved plan: a project holds one approved plan at a time.
    if (status === "approved") {
      const cleared = await sb.from("project_plans").update({ status: "draft" }).eq("project_id", projectId).eq("status", "approved");
      if (cleared.error) {
        setBusy(false);
        setError(cleared.error.message);
        return;
      }
    }
    const user = await sb.auth.getUser();
    const insert = await sb.from("project_plans").insert({
      workspace_id: row.workspace_id,
      organization_id: row.organization_id,
      project_id: projectId,
      status,
      goal: built.goal,
      plan: built,
      missing_goal_fields: built.missing_goal_fields,
      missing_knowledge: built.dependencies.missing_knowledge,
      approved_at: status === "approved" ? new Date().toISOString() : null,
      approved_by: status === "approved" ? user.data.user?.id ?? null : null,
    }).select("id,status,goal,created_at,approved_at").maybeSingle();
    setBusy(false);
    if (insert.error) {
      setError(insert.error.message);
      return;
    }
    setSaved(insert.data as SavedPlan);
    setNote(status === "approved" ? "الخطة معتمدة. السلسلة ماشية على الخطة دي." : "الخطة محفوظة كمسودة.");
  };

  return (
    <Shell
      title="خطة المشروع"
      actions={projectId ? <Link href={`/run/?id=${projectId}`} className="btn btn-quiet">افتح التشغيل</Link> : null}
    >
      {!projectId && <ProjectPicker basePath="/plan" title="خطة المشروع" description="الخطة بتتبني لمشروع واحد. اختاري المشروع وهنفتح خطته." />}
      {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

      {projectId && (
        <>
          <section className="card" style={{ marginBottom: 16 }}>
            <h2 className="text-lg font-semibold">١) الهدف{product ? ` — ${product}` : ""}</h2>
            <p className="text-sm text-muted">الخطة مبنيّة على اللي بتكتبه هنا. الحقل الفاضي بيفضل فاضي، وبيتسجل إنه ناقص.</p>
            <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
              {goalFieldLabels().map(({ key, label }) => (
                <label key={key} style={{ display: "grid", gap: 4 }}>
                  <span className="text-sm">{label}</span>
                  {key === "priority" ? (
                    <select
                      className="field-input"
                      value={goal.priority ?? "normal"}
                      onChange={(e) => setGoal((g) => ({ ...g, priority: e.target.value as PlanGoal["priority"] }))}
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p.value} value={p.value}>{p.label}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="field-input"
                      value={(goal[key] as string | undefined) ?? ""}
                      placeholder={key === "deadline" ? "2027-03-31" : ""}
                      onChange={(e) => setGoal((g) => ({ ...g, [key]: e.target.value }))}
                    />
                  )}
                </label>
              ))}
            </div>
            {plan.missing_goal_fields.length > 0 && (
              <p className="text-sm" style={{ marginTop: 10 }}>
                ناقص في الهدف: <strong>{plan.missing_goal_fields.join(" · ")}</strong>
              </p>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 14, alignItems: "center", flexWrap: "wrap" }}>
              <button className="btn" onClick={() => void save("draft")} disabled={busy}>احفظ مسودة</button>
              <button className="btn btn-quiet" onClick={() => void save("approved")} disabled={busy}>اعتمد الخطة</button>
              <span className="text-sm text-muted">
                {saved
                  ? `آخر نسخة: ${saved.status === "approved" ? "معتمدة" : "مسودة"} · ${new Date(saved.created_at).toLocaleString("ar-EG")}`
                  : "مفيش خطة محفوظة بعد"}
              </span>
            </div>
          </section>

          <section className="card" style={{ marginBottom: 16 }}>
            <h2 className="text-lg font-semibold">٢) تقسيم الهدف</h2>
            <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
              {plan.phases.map((phase, i) => (
                <div key={phase.key} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <strong>{i + 1}. {phase.title}</strong>
                    <span className="text-sm text-muted">{phase.stages.length} مرحلة</span>
                  </div>
                  <p className="text-sm" style={{ margin: "6px 0" }}>{phase.titles.join(" · ")}</p>
                  {phase.blocked_by.length > 0 ? (
                    <p className="text-sm" style={{ color: "var(--warn, #b45309)" }}>
                      محتاج من البراند برين: {phase.blocked_by.join(" · ")}
                    </p>
                  ) : (
                    <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>كل اللي محتاجه موجود في البراند برين.</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="card" style={{ marginBottom: 16 }}>
            <h2 className="text-lg font-semibold">٣) التبعيات</h2>
            <p className="text-sm" style={{ marginTop: 8 }}>
              الوكلاء: {plan.dependencies.agents.length} · مصادر شغالة:{" "}
              {plan.dependencies.apis.length ? plan.dependencies.apis.join(" · ") : "مفيش مصادر خارجية متصلة"} · ملفات:{" "}
              {plan.dependencies.files.length || "مفيش"}
            </p>
            <p className="text-sm">
              موافقات بشرية عند: {plan.dependencies.approvals.length ? plan.dependencies.approvals.join(" · ") : "مفيش"}
            </p>
            <p className="text-sm">
              معرفة ناقصة في البراند برين ({plan.dependencies.missing_knowledge.length}):{" "}
              {plan.dependencies.missing_knowledge.length ? plan.dependencies.missing_knowledge.join(" · ") : "مفيش"}
            </p>
          </section>

          <section className="card">
            <h2 className="text-lg font-semibold">٤) خريطة التنفيذ</h2>
            <p className="text-sm" style={{ marginTop: 8 }}>
              المسار الحرج ({plan.graph.critical_path.length} مرحلة): {plan.graph.critical_path.join(" ← ")}
            </p>
            <p className="text-sm">
              مراحل تنفع تشتغل مع بعض:{" "}
              {plan.graph.parallel.length ? plan.graph.parallel.map((g) => `[${g.join(" · ")}]`).join("  ") : "مفيش"}
            </p>
            {problems.length > 0 && <p className="text-sm" style={{ color: "var(--destructive)" }}>{problems.join(" · ")}</p>}
          </section>
        </>
      )}
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <PlanPage />
    </AuthGuard>
  );
}
