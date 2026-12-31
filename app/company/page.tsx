"use client";
// The company's own memory: what it decided works, and what it is trying to achieve.
//
// Both are read by every stage, so this page is where the owner writes the rules once instead of
// repeating them in every prompt. Nothing here is generated: a playbook is written by a person.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton, Textarea } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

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

const kindLabel = (pairs: Array<[string, string]>, value: string) => pairs.find(([key]) => key === value)?.[1] ?? "بند";

function Company() {
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const [pb, setPb] = useState({ kind: "media_buying_playbook", title: "", body: "" });
  const [goal, setGoal] = useState({ kind: "quarterly_goal", statement: "", metric: "", target: "" });

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const [pRes, gRes] = await Promise.all([
      sb.from("playbooks").select("id,kind,title,body,status").order("created_at", { ascending: false }).limit(100),
      sb.from("ceo_memory").select("id,kind,statement,metric,target,status").order("created_at", { ascending: false }).limit(100),
    ]);
    if (pRes.error) setError(humanError(pRes.error));
    else setPlaybooks((pRes.data ?? []) as Playbook[]);
    if (gRes.error) setError(humanError(gRes.error));
    else setGoals((gRes.data ?? []) as Goal[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function addPlaybook() {
    if (!pb.title.trim() || !pb.body.trim()) { setError("البلايبوك محتاج عنوان ونص."); return; }
    setBusy(true); setError(null); setNotice(null);
    const sb = supabase();
    const { data: session } = await sb.auth.getSession();
    // Read back: a refused insert answers with no rows and no error, and «كل المراحل الجاية هتقراه» over a
    // playbook that was never written is every stage running on a rule nobody set.
    const { data: written, error: writeError } = await sb.from("playbooks").insert({
      workspace_id: await workspaceId(sb),
      organization_id: await organizationId(sb),
      kind: pb.kind,
      title: pb.title.trim(),
      body: pb.body.trim(),
      source: "المالك",
      status: "active",
      created_by: session.session?.user.id ?? null,
    }).select("id");
    if (writeError) setError(humanWriteError(writeError));
    else if (!((written ?? []) as unknown[]).length) setError("البلايبوك ماتحفظش — مفيش صف رجع من القاعدة. يا إما مش من حقك تكتب بلايبوك، يا إما البيانات مرفوضة.");
    else { setNotice("اتحفظ البلايبوك — كل المراحل الجاية هتقراه."); setPb({ ...pb, title: "", body: "" }); await load(); }
    setBusy(false);
  }

  async function addGoal() {
    if (!goal.statement.trim()) { setError("الهدف محتاج جملة."); return; }
    setBusy(true); setError(null); setNotice(null);
    const sb = supabase();
    const { data: session } = await sb.auth.getSession();
    const target = goal.target.trim() ? Number(goal.target) : null;
    const { data: written, error: writeError } = await sb.from("ceo_memory").insert({
      workspace_id: await workspaceId(sb),
      organization_id: await organizationId(sb),
      kind: goal.kind,
      statement: goal.statement.trim(),
      metric: goal.metric.trim() || null,
      target: Number.isFinite(target as number) ? target : null,
      source: "المالك",
      created_by: session.session?.user.id ?? null,
    }).select("id");
    if (writeError) setError(humanWriteError(writeError));
    else if (!((written ?? []) as unknown[]).length) setError("الهدف ماتحفظش — مفيش صف رجع من القاعدة. يا إما مش من حقك تكتب هدف، يا إما البيانات مرفوضة.");
    else { setNotice("اتحفظ الهدف — كل مرحلة بتقراه وبتقول لو تعارضت معاه."); setGoal({ ...goal, statement: "", metric: "", target: "" }); await load(); }
    setBusy(false);
  }

  return (
    <AuthGuard>
      <Shell title="ذاكرة الشركة">
        <PageHeader
          eyebrow="البراند"
          title="ذاكرة الشركة"
          description="اللي الشركة قررت إنه شغال، واللي بتحاول توصله. كل مرحلة بتقرا الاتنين، فبتكتب القاعدة مرة واحدة هنا بدل ما تكررها في كل برومت."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(goals.length))} هدف`}</Badge>}
              {loading ? null : <Badge tone="info">{`${toArabicDigits(String(playbooks.length))} قاعدة`}</Badge>}
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
          {notice ? <Banner tone="success">{notice}</Banner> : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={110} />
              <Skeleton height={110} />
            </div>
          ) : (
            <>
              <Card title="أهداف الشركة" description="كل مرحلة بتقرا الأهداف دي، وأي قرار بيتعارض معاها لازم يقول كده صريح.">
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end", minWidth: 0 }}>
                  <Select label="النوع" value={goal.kind} onChange={(next) => setGoal({ ...goal, kind: next })} options={GOAL_KINDS.map(([value, label]) => ({ value, label }))} />
                  <Input label="الهدف" value={goal.statement} onChange={(next) => setGoal({ ...goal, statement: next })} placeholder="نضاعف الطلبات الشهر الجاي" />
                  <Input label="المؤشر" value={goal.metric} onChange={(next) => setGoal({ ...goal, metric: next })} placeholder="الطلبات" />
                  <Input label="الرقم" value={goal.target} onChange={(next) => setGoal({ ...goal, target: next })} placeholder="مثال: 500" />
                </div>
                <div style={{ marginTop: "var(--space-3)" }}>
                  <Button onClick={() => void addGoal()} loading={busy}>ضيف هدف</Button>
                </div>

                <div style={{ marginTop: "var(--space-4)", display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {goals.length === 0 ? (
                    <EmptyState art="generic" title="مفيش أهداف مسجلة" description="اكتب أول هدف فوق — الرؤية أو هدف الربع — وكل المراحل هتقراه من هنا." />
                  ) : (
                    goals.map((g) => (
                      <div key={g.id} style={{ display: "grid", gap: 4, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                          <Badge tone="neutral">{kindLabel(GOAL_KINDS, g.kind)}</Badge>
                          {g.metric ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`${g.metric}${g.target !== null ? ` = ${toArabicDigits(String(g.target))}` : ""}`}</span> : null}
                        </div>
                        <span style={{ fontSize: "var(--text-sm)", color: "var(--text-primary)", lineHeight: 1.8 }}>{g.statement}</span>
                      </div>
                    ))
                  )}
                </div>
              </Card>

              <Card title="قواعد الشركة" description="اللي جربته ونجح: إجراء، قاعدة قرار، قالب حملة. كل المراحل بتقراه زي ما هو.">
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end", minWidth: 0 }}>
                  <Select label="النوع" value={pb.kind} onChange={(next) => setPb({ ...pb, kind: next })} options={PLAYBOOK_KINDS.map(([value, label]) => ({ value, label }))} />
                  <Input label="العنوان" value={pb.title} onChange={(next) => setPb({ ...pb, title: next })} placeholder="ابدأ بالميتا قبل التيك توك" />
                </div>
                <div style={{ marginTop: "var(--space-3)" }}>
                  <Textarea label="النص" rows={5} value={pb.body} onChange={(next) => setPb({ ...pb, body: next })} placeholder="اختبر 3 كرياتيف على ميزانية صغيرة قبل التوسع، ومتعديش 500 جنيه في اليوم في أول أسبوع." />
                </div>
                <div style={{ marginTop: "var(--space-3)" }}>
                  <Button onClick={() => void addPlaybook()} loading={busy}>احفظ البلايبوك</Button>
                </div>

                <div style={{ marginTop: "var(--space-4)", display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {playbooks.length === 0 ? (
                    <EmptyState art="generic" title="مفيش قواعد مسجلة" description="أول قاعدة بتكتبها هنا بتتقرا في كل مرحلة من غير ما تكررها في البرومت." />
                  ) : (
                    playbooks.map((p) => (
                      <div key={p.id} style={{ display: "grid", gap: 4, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                          <Badge tone="neutral">{kindLabel(PLAYBOOK_KINDS, p.kind)}</Badge>
                          <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{p.title}</strong>
                        </div>
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.8 }}>{p.body.slice(0, 200)}</span>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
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
