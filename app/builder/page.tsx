"use client";
// Agent Builder: build one agent, watch the prompt take shape, put it in the chain.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { sentence } from "@/lib/ui/messages";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton, Textarea } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type Agent = { id: string; name: string; key: string; order_no: number; is_builtin: boolean };

const EMPTY = { name: "", mission: "", role: "", inputs: "", successCriteria: "", memory: "", validation: "", tests: "", retry: "", approval: "", escalation: "", prompt: "" };

function Builder() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  // «0 مرحلة» و«مفيش مراحل» قبل القراية مش صحيحين.
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(EMPTY);

  const load = useCallback(async () => {
    const { data, error: readError } = await supabase()
      .from("agent_definitions")
      .select("id,name,key,order_no,is_builtin")
      .is("deleted_at", null)
      .order("order_no");
    if (readError) setError(humanError(readError)); else setAgents((data ?? []) as Agent[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function send(payload: Record<string, unknown>) {
    setBusy(true); setError(null); setOk(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return null; }
      const res = await fetch("/api/agents", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
      const body = (await res.json()) as { ok?: boolean; code?: string; message?: string; orderNo?: number };
      if (!res.ok || !body.ok) { setError(sentence(body.code, body.message)); return null; }
      await load();
      return body;
    } catch (thrown) {
      // `send` is behind every button on the screen; a silent throw was every one of them going quiet.
      setError(`الإرسال مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    const body = await send({ action: "create", ...form });
    if (body) {
      setOk(`الوكيل اتضاف بترتيب ${toArabicDigits(String(body.orderNo ?? agents.length + 1))} — بقى في السلسلة من أول تشغيلة جاية.`);
      setForm(EMPTY);
    }
  }

  const custom = agents.filter((agent) => !agent.is_builtin);
  const promptChars = form.prompt.trim().length;

  return (
    <AuthGuard>
      <Shell title="بناء وكيل">
        <PageHeader
          eyebrow="التشغيل"
          title="بناء وكيل"
          description="وكيل واحد بالعقد الكامل: مهمته، مدخلاته، معايير نجاحه، تحققه، اختباراته، وإعادة المحاولة. البرومت لازم 120 حرف على الأقل، والسلسلة بتتقري من فوق لتحت."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(agents.length))} مرحلة`}</Badge>}
              <Badge tone={custom.length ? "info" : "neutral"}>{`${toArabicDigits(String(custom.length))} من عندك`}</Badge>
              <Button onClick={() => void create()} loading={busy} disabled={promptChars < 120}>ضيف الوكيل للسلسلة</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
          {ok ? <Banner tone="success">{ok}</Banner> : null}

          <Card title="الهوية" description="اسم الوكيل ودوره في سطر واحد.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", minWidth: 0 }}>
              <Input label="الاسم" value={form.name} onChange={(next) => setForm({ ...form, name: next })} placeholder="محلل عروض المنافسين" required />
              <Input label="الدور" value={form.role} onChange={(next) => setForm({ ...form, role: next })} placeholder="تحليل عروض وتحديد الفجوة" />
            </div>
            <div style={{ marginTop: "var(--space-3)" }}>
              <Input label="المهمة" value={form.mission} onChange={(next) => setForm({ ...form, mission: next })} placeholder="يقارن عروض المنافسين ويطلع فرق واحد قابل للتنفيذ" />
            </div>
          </Card>

          <Card title="المدخلات ومعايير النجاح" description="سطر لكل مدخل — والمخرج بيتقبل أو يترفض على المعايير دي.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", minWidth: 0 }}>
              <Textarea label="المدخلات" value={form.inputs} onChange={(next) => setForm({ ...form, inputs: next })} rows={4} placeholder={"برين البراند\nمخرج مرحلة البحث"} help="سطر لكل مدخل." />
              <Textarea label="معايير النجاح" value={form.successCriteria} onChange={(next) => setForm({ ...form, successCriteria: next })} rows={4} placeholder={"كل رقم مصدره مذكور\nمفيش فصحى"} help="سطر لكل معيار." />
            </div>
          </Card>

          <Card title="الذاكرة والتحقق" description="إيه اللي بيفضل معاه من تشغيلة لتشغيلة، وإيه اللي بيخلي المخرج مقبول.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", minWidth: 0 }}>
              <Textarea label="الذاكرة" value={form.memory} onChange={(next) => setForm({ ...form, memory: next })} rows={3} placeholder={"فريموركات المرحلة السابقة\nاعتراضات الجمهور المسجّلة"} help="سطر لكل عنصر." />
              <Textarea label="التحقق" value={form.validation} onChange={(next) => setForm({ ...form, validation: next })} rows={3} placeholder={"كل رقم مصدره مذكور\nمفيش ادعاء طبي"} />
              <Textarea label="الاختبارات" value={form.tests} onChange={(next) => setForm({ ...form, tests: next })} rows={3} placeholder={"مخرج فيه مصدر وهمي يترفض\nمخرج بلا CTA يترفض"} />
            </div>
          </Card>

          <Card title="الحوكمة" description="لما يترفض، لما يستأذن، ولما يسأل بدل ما يخمّن.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", minWidth: 0 }}>
              <Textarea label="الإعادة" value={form.retry} onChange={(next) => setForm({ ...form, retry: next })} rows={3} placeholder={"محاولة تصحيح واحدة بالأخطاء نفسها\nبعدها يتعلّم للمراجعة"} />
              <Textarea label="الاعتماد" value={form.approval} onChange={(next) => setForm({ ...form, approval: next })} rows={3} placeholder={"مفيش نشر\nمفيش صرف"} help="إيه اللي ميتعملش من غير إنسان." />
              <Textarea label="التصعيد" value={form.escalation} onChange={(next) => setForm({ ...form, escalation: next })} rows={3} placeholder={"لو لغة الجمهور مش مسجّلة\nلو الرقم مش موجود في البرين"} help="إمتى يسأل بدل ما يخمّن." />
            </div>
          </Card>

          <Card title="البرومت" description="البرومت بيتلف حوليه نفس قواعد المنصة: عامية مصرية، مفيش فصحى، الرد منظّم بمفاتيح داخلية مش نص حر، ووسم مصدر لكل رقم.">
            <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
              <Textarea
                label="نص البرومت"
                value={form.prompt}
                onChange={(next) => setForm({ ...form, prompt: next })}
                rows={8}
                placeholder="انت محلل عروض… اقرا برين البراند… اطلع 3 فروق…"
                error={promptChars > 0 && promptChars < 120 ? "أقل من 120 حرف — البرومت القصير بيترفض." : null}
                help={`${toArabicDigits(String(promptChars))} حرف — أقل من 120 مرفوض.`}
              />
              <div>
                <Button onClick={() => void create()} loading={busy} disabled={promptChars < 120}>ضيف الوكيل للسلسلة</Button>
              </div>
            </div>
          </Card>

          <Card title="السلسلة" description="الترتيب اللي المراحل بتشتغل بيه، ومنها اللي انت ضفته.">
            {agents.length === 0 ? (
              <EmptyState
                art="generic"
                title="مفيش مراحل مسجلة"
                description="أول ما تضيف وكيل، هيظهر هنا بترتيبه في السلسلة."
              />
            ) : (
              <ol style={{ display: "grid", gap: 0, listStyle: "none", padding: 0, margin: 0 }}>
                {agents.map((agent, index) => (
                  <li
                    key={agent.id}
                    style={{
                      display: "flex",
                      gap: 10,
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      borderTop: index === 0 ? "none" : "1px solid var(--border-hair)",
                      padding: "10px 0",
                    }}
                  >
                    <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{`${toArabicDigits(String(index + 1))}. ${agent.name}`}</strong>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{agent.is_builtin ? "من مكتبة المنصة" : "من عندك"}</span>
                    </div>
                    {agent.is_builtin ? (
                      <Badge tone="neutral">أساسي</Badge>
                    ) : (
                      <Button kind="secondary" size="sm" disabled={busy} onClick={() => void send({ action: "delete", id: agent.id })}>احذف</Button>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AuthGuard><Builder /></AuthGuard>;
}
