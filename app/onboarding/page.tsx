"use client";
// Onboarding: the five steps from an empty workspace to a run that produced something, each one
// checked against the rows that prove it — not against a checkbox the person ticked.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { ALL_FIELDS } from "@/lib/brand-brain/catalog";
import { Card } from "@/components/ui";

type Step = { key: string; title: string; done: boolean; detail: string; href: string };

function OnboardingPage() {
  const [state, setState] = useState<{ projects: number; filled: number; plan: boolean; runs: number; outputs: number; projectId: string | null }>({
    projects: 0,
    filled: 0,
    plan: false,
    runs: 0,
    outputs: 0,
    projectId: null,
  });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const projects = await sb.from("projects").select("id,product_name").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (projects.error) {
      setError(projects.error.message);
      return;
    }
    const projectId = (projects.data as { id: string } | null)?.id ?? null;
    const [fields, plan, runs, outputs, count] = await Promise.all([
      projectId ? sb.from("brand_brain_fields").select("field_key,value").eq("project_id", projectId).limit(500) : Promise.resolve({ data: [], error: null }),
      projectId ? sb.from("project_plans").select("status").eq("project_id", projectId).eq("status", "approved").limit(1) : Promise.resolve({ data: [], error: null }),
      projectId ? sb.from("runs").select("id", { count: "exact", head: true }).eq("project_id", projectId) : Promise.resolve({ count: 0, error: null }),
      sb.from("stage_outputs").select("id", { count: "exact", head: true }),
      sb.from("projects").select("id", { count: "exact", head: true }),
    ]);
    const filled = ((fields as { data: { field_key: string; value: unknown }[] | null }).data ?? []).filter((row) => {
      const value = row.value;
      if (value === null || value === undefined) return false;
      if (typeof value === "string") return value.trim() !== "";
      if (Array.isArray(value)) return value.length > 0;
      return true;
    }).length;
    setState({
      projects: count.count ?? 0,
      filled,
      plan: ((plan as { data: unknown[] | null }).data ?? []).length > 0,
      runs: runs.count ?? 0,
      outputs: outputs.count ?? 0,
      projectId,
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const steps = useMemo<Step[]>(() => {
    const q = state.projectId ? `?id=${state.projectId}` : "";
    return [
      { key: "project", title: "أنشئ مشروع", done: state.projects > 0, detail: state.projects > 0 ? `${state.projects} مشروع` : "مفيش مشروع لسه", href: "/dashboard" },
      { key: "brain", title: "املأ البراند برين", done: state.filled >= 20, detail: `${state.filled} من ${ALL_FIELDS.length} حقل`, href: `/brand/${q}` },
      { key: "plan", title: "اعتمد خطة المشروع", done: state.plan, detail: state.plan ? "فيه خطة معتمدة" : "مفيش خطة معتمدة", href: `/plan/${q}` },
      { key: "run", title: "شغّل السلسلة", done: state.runs > 0, detail: state.runs > 0 ? `${state.runs} تشغيلة` : "مفيش تشغيل", href: `/run/${q}` },
      { key: "outputs", title: "راجع المخرجات", done: state.outputs > 0, detail: `${state.outputs} مخرج مرحلـة`, href: `/outputs/${q}` },
    ];
  }, [state]);

  const done = steps.filter((step) => step.done).length;

  return (
    <AuthGuard>
      <Shell title="البداية">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        <Card title={`${done} من ${steps.length} خطوات`} note="كل خطوة بتتحقق من صفوف حقيقية، مش من علامة اتأشرت.">
          <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {steps.map((step, i) => (
              <li key={step.key} style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", borderBottom: "1px solid var(--border)", padding: "10px 0" }}>
                <span className="text-sm">
                  <strong>{i + 1}. {step.title}</strong>
                  <span className="block text-xs text-muted">{step.detail}</span>
                </span>
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="text-xs" style={{ color: step.done ? "var(--ok, #0a7)" : "#b45309" }}>{step.done ? "خلص" : "مستني"}</span>
                  <Link href={step.href} className="btn btn-quiet" style={{ fontSize: 12, padding: "2px 8px" }}>افتح</Link>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <OnboardingPage />;
}
