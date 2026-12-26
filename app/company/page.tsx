"use client";
// The company's own memory: what it decided works, and what it is trying to achieve.
//
// Both are read by every stage, so this page is where the owner writes the rules once instead of
// repeating them in every prompt. Nothing here is generated: a playbook is written by a person.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";

type Playbook = { id: string; kind: string; title: string; body: string; status: string };
type Goal = { id: string; kind: string; statement: string; metric: string | null; target: number | null; status: string };

const PLAYBOOK_KINDS: Array<[string, string]> = [
  ["sop", "إجراء"],
  ["framework", "فريمورك"],
  ["decision_rule", "قاعدة قرار"],
  ["best_practice", "أفضل ممارسة"],
  ["campaign_template", "قالب حملة"],
  ["sales_playbook", "بلايبوك بيع"],
  ["creative_playbook", "بلايبوك كرياتيف"],
  ["media_buying_playbook", "بلايبوك ميديا بايينج"],
];

const GOAL_KINDS: Array<[string, string]> = [
  ["vision", "الرؤية"],
  ["long_term_strategy", "استراتيجية طويلة"],
  ["annual_goal", "هدف سنوي"],
  ["quarterly_goal", "هدف ربع"],
  ["company_goal", "هدف الشركة"],
  ["priority", "أولوية"],
  ["risk", "خطر"],
];

function Company() {
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [pb, setPb] = useState({ kind: "media_buying_playbook", title: "", body: "" });
  const [goal, setGoal] = useState({ kind: "quarterly_goal", statement: "", metric: "", target: "" });

  const load = useCallback(async () => {
    const sb = supabase();
    const [pRes, gRes] = await Promise.all([
      sb.from("playbooks").select("id,kind,title,body,status").order("created_at", { ascending: false }).limit(100),
      sb.from("ceo_memory").select("id,kind,statement,metric,target,status").order("created_at", { ascending: false }).limit(100),
    ]);
    if (pRes.error) setError(pRes.error.message);
    else setPlaybooks((pRes.data ?? []) as Playbook[]);
    if (gRes.error) setError(gRes.error.message);
    else setGoals((gRes.data ?? []) as Goal[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function addPlaybook() {
    if (!pb.title.trim() || !pb.body.trim()) { setError("البلايبوك محتاج عنوان ونص."); return; }
    setBusy(true); setError(null);
    const sb = supabase();
    const { data: session } = await sb.auth.getSession();
    const { error: writeError } = await sb.from("playbooks").insert({
      workspace_id: await workspaceId(sb),
      organization_id: await organizationId(sb),
      kind: pb.kind,
      title: pb.title.trim(),
      body: pb.body.trim(),
      source: "المالك",
      status: "active",
      created_by: session.session?.user.id ?? null,
    });
    if (writeError) setError(writeError.message);
    else { setNotice("اتحفظ البلايبوك — كل المراحل الجاية هتقراه."); setPb({ ...pb, title: "", body: "" }); await load(); }
    setBusy(false);
  }

  async function addGoal() {
    if (!goal.statement.trim()) { setError("الهدف محتاج جملة."); return; }
    setBusy(true); setError(null);
    const sb = supabase();
    const { data: session } = await sb.auth.getSession();
    const target = goal.target.trim() ? Number(goal.target) : null;
    const { error: writeError } = await sb.from("ceo_memory").insert({
      workspace_id: await workspaceId(sb),
      organization_id: await organizationId(sb),
      kind: goal.kind,
      statement: goal.statement.trim(),
      metric: goal.metric.trim() || null,
      target: Number.isFinite(target as number) ? target : null,
      source: "المالك",
      created_by: session.session?.user.id ?? null,
    });
    if (writeError) setError(writeError.message);
    else { setNotice("اتحفظ الهدف — كل مرحلة بتقراه وبتقول لو تعارضت معاه."); setGoal({ ...goal, statement: "", metric: "", target: "" }); await load(); }
    setBusy(false);
  }

  return (
    <Shell title="ذاكرة الشركة">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {notice && <p className="mb-4 border border-line px-3 py-2 text-xs text-muted">{notice}</p>}

      <section className="mb-6 border border-line p-4">
        <h2 className="mb-1 text-sm font-semibold">أهداف الشركة (CEO memory)</h2>
        <p className="mb-3 text-xs text-muted">كل مرحلة بتقرا الأهداف دي، وأي قرار بيتعارض معاها لازم يقول كده صريح.</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs">النوع
            <select className="mt-1 border border-line px-2 py-1" value={goal.kind} onChange={(e) => setGoal({ ...goal, kind: e.target.value })}>
              {GOAL_KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="min-w-[240px] flex-1 text-xs">الهدف
            <input className="mt-1 w-full border border-line px-2 py-1" value={goal.statement} onChange={(e) => setGoal({ ...goal, statement: e.target.value })} placeholder="نضاعف الطلبات الشهر الجاي" />
          </label>
          <label className="text-xs">المؤشر
            <input className="mt-1 w-24 border border-line px-2 py-1" value={goal.metric} onChange={(e) => setGoal({ ...goal, metric: e.target.value })} placeholder="orders" />
          </label>
          <label className="text-xs">الرقم
            <input className="mt-1 w-20 border border-line px-2 py-1" value={goal.target} onChange={(e) => setGoal({ ...goal, target: e.target.value })} placeholder="500" />
          </label>
          <button onClick={addGoal} disabled={busy} className="btn btn-primary">ضيف هدف</button>
        </div>
        <ul className="mt-3 space-y-2">
          {goals.map((g) => (
            <li key={g.id} className="border border-line px-3 py-2 text-sm">
              <span className="text-xs text-muted">{GOAL_KINDS.find(([v]) => v === g.kind)?.[1] ?? g.kind} · </span>
              {g.statement}
              {g.metric && <span className="text-xs text-muted"> · {g.metric}{g.target !== null ? ` = ${g.target}` : ""}</span>}
            </li>
          ))}
          {goals.length === 0 && <li className="text-xs text-muted">مفيش أهداف مسجلة.</li>}
        </ul>
      </section>

      <section className="border border-line p-4">
        <h2 className="mb-1 text-sm font-semibold">قواعد الشركة (playbooks)</h2>
        <p className="mb-3 text-xs text-muted">اللي جربته ونجح: إجراء، قاعدة قرار، قالب حملة… كل المراحل بتقراه زي ما هو.</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs">النوع
            <select className="mt-1 border border-line px-2 py-1" value={pb.kind} onChange={(e) => setPb({ ...pb, kind: e.target.value })}>
              {PLAYBOOK_KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="min-w-[200px] flex-1 text-xs">العنوان
            <input className="mt-1 w-full border border-line px-2 py-1" value={pb.title} onChange={(e) => setPb({ ...pb, title: e.target.value })} placeholder="ابدأ بالميتا قبل التيك توك" />
          </label>
        </div>
        <label className="mt-2 block text-xs">النص
          <textarea className="mt-1 h-24 w-full border border-line px-2 py-1" value={pb.body} onChange={(e) => setPb({ ...pb, body: e.target.value })} placeholder="اختبر ٣ كرياتيف على ميزانية صغيرة قبل التوسع، ومتعديش ٥٠٠ جنيه في اليوم في أول أسبوع." />
        </label>
        <button onClick={addPlaybook} disabled={busy} className="btn btn-primary mt-2">احفظ البلايبوك</button>
        <ul className="mt-3 space-y-2">
          {playbooks.map((p) => (
            <li key={p.id} className="border border-line px-3 py-2 text-sm">
              <span className="text-xs text-muted">{PLAYBOOK_KINDS.find(([v]) => v === p.kind)?.[1] ?? p.kind} · </span>
              <strong>{p.title}</strong>
              <p className="mt-1 text-xs text-muted">{p.body.slice(0, 200)}</p>
            </li>
          ))}
          {playbooks.length === 0 && <li className="text-xs text-muted">مفيش قواعد مسجلة.</li>}
        </ul>
      </section>
    </Shell>
  );
}

/** The workspace and organization a new row belongs to: the owner's first, which RLS checks anyway. */
async function workspaceId(sb: ReturnType<typeof supabase>): Promise<string> {
  const { id } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  return id ?? "";
}

async function organizationId(sb: ReturnType<typeof supabase>): Promise<string> {
  const { data } = await sb.from("organizations").select("id").limit(1).maybeSingle();
  return String((data as { id?: string } | null)?.id ?? "");
}

export default function Page() {
  return <AuthGuard><Company /></AuthGuard>;
}
