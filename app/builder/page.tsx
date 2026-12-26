"use client";
// Agent Builder: build one agent, watch the prompt take shape, put it in the chain.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { sentence } from "@/lib/ui/messages";

type Agent = { id: string; name: string; key: string; order_no: number; is_builtin: boolean };

function Builder() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", mission: "", role: "", inputs: "", successCriteria: "", memory: "", validation: "", tests: "", retry: "", approval: "", escalation: "", prompt: "" });

  const load = useCallback(async () => {
    const { data, error: readError } = await supabase()
      .from("agent_definitions")
      .select("id,name,key,order_no,is_builtin")
      .is("deleted_at", null)
      .order("order_no");
    if (readError) setError(readError.message); else setAgents((data ?? []) as Agent[]);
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
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    const body = await send({ action: "create", ...form });
    if (body) {
      setOk(`الوكيل اتضاف بترتيب ${body.orderNo} — بقى في السلسلة من أول تشغيلة جاية.`);
      setForm({ name: "", mission: "", role: "", inputs: "", successCriteria: "", memory: "", validation: "", tests: "", retry: "", approval: "", escalation: "", prompt: "" });
    }
  }

  const custom = agents.filter((a) => !a.is_builtin);
  const promptChars = form.prompt.trim().length;

  return (
    <Shell title="بناء وكيل">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {ok && <p className="mb-4 border border-line px-3 py-2 text-xs">{ok}</p>}

      <section className="mb-6 border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">وكيل جديد</h2>
        <div className="flex flex-wrap gap-2">
          <label className="min-w-[200px] flex-1 text-xs">الاسم
            <input className="mt-1 w-full border border-line px-2 py-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="محلل عروض المنافسين" />
          </label>
          <label className="min-w-[200px] flex-1 text-xs">الدور
            <input className="mt-1 w-full border border-line px-2 py-1" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="تحليل عروض وتحديد الفجوة" />
          </label>
        </div>
        <label className="mt-2 block text-xs">المهمة
          <input className="mt-1 w-full border border-line px-2 py-1" value={form.mission} onChange={(e) => setForm({ ...form, mission: e.target.value })} placeholder="يقارن عروض المنافسين ويطلع فرق واحد قابل للتنفيذ" />
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className="min-w-[200px] flex-1 text-xs">المدخلات (سطر لكل واحد)
            <textarea className="mt-1 h-20 w-full border border-line px-2 py-1" value={form.inputs} onChange={(e) => setForm({ ...form, inputs: e.target.value })} placeholder="برين البراند&#10;مخرج مرحلة البحث" />
          </label>
          <label className="min-w-[200px] flex-1 text-xs">معايير النجاح
            <textarea className="mt-1 h-20 w-full border border-line px-2 py-1" value={form.successCriteria} onChange={(e) => setForm({ ...form, successCriteria: e.target.value })} placeholder="كل رقم مصدره مذكور&#10;مفيش فصحى" />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className="min-w-[200px] flex-1 text-xs">الذاكرة (سطر لكل واحد)
            <textarea className="mt-1 h-16 w-full border border-line px-2 py-1" value={form.memory} onChange={(e) => setForm({ ...form, memory: e.target.value })} placeholder="فريموركات المرحلة السابقة&#10;اعتراضات الجمهور المسجّلة" />
          </label>
          <label className="min-w-[200px] flex-1 text-xs">التحقق (إيه اللي يخلي المخرج مقبول)
            <textarea className="mt-1 h-16 w-full border border-line px-2 py-1" value={form.validation} onChange={(e) => setForm({ ...form, validation: e.target.value })} placeholder="كل رقم مصدره مذكور&#10;مفيش ادعاء طبي" />
          </label>
          <label className="min-w-[200px] flex-1 text-xs">الاختبارات (إزاي نتأكد إنه لسه شغال)
            <textarea className="mt-1 h-16 w-full border border-line px-2 py-1" value={form.tests} onChange={(e) => setForm({ ...form, tests: e.target.value })} placeholder="مخرج فيه مصدر وهمي يترفض&#10;مخرج بلا CTA يترفض" />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className="min-w-[200px] flex-1 text-xs">الإعادة (لما المخرج يترفض)
            <textarea className="mt-1 h-16 w-full border border-line px-2 py-1" value={form.retry} onChange={(e) => setForm({ ...form, retry: e.target.value })} placeholder="محاولة تصحيح واحدة بالأخطاء نفسها&#10;بعدها يتعلّم للمراجعة" />
          </label>
          <label className="min-w-[200px] flex-1 text-xs">الاعتماد (إيه اللي ميتعملش من غير إنسان)
            <textarea className="mt-1 h-16 w-full border border-line px-2 py-1" value={form.approval} onChange={(e) => setForm({ ...form, approval: e.target.value })} placeholder="مفيش نشر&#10;مفيش صرف" />
          </label>
          <label className="min-w-[200px] flex-1 text-xs">التصعيد (إمتى يسأل بدل ما يخمّن)
            <textarea className="mt-1 h-16 w-full border border-line px-2 py-1" value={form.escalation} onChange={(e) => setForm({ ...form, escalation: e.target.value })} placeholder="لو لغة الجمهور مش مسجّلة&#10;لو الرقم مش موجود في البرين" />
          </label>
        </div>
        <label className="mt-2 block text-xs">البرومت ({promptChars} حرف — أقل من ١٢٠ مرفوض)
          <textarea className="mt-1 h-40 w-full border border-line px-2 py-1" value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} placeholder="انت محلل عروض… اقرا برين البراند… اطلع ٣ فروق…" />
        </label>
        <button onClick={create} disabled={busy || promptChars < 120} className="btn btn-primary mt-2">ضيف الوكيل للسلسلة</button>
        <p className="mt-2 text-xs text-muted">البرومت بيتلف حوليه نفس قواعد المنصة: عامية مصرية، مفيش فصحى، JSON داخلي بمفاتيح، ووسم مصدر لكل رقم.</p>
      </section>

      <section className="border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">السلسلة ({agents.length} مرحلة · منها {custom.length} من عندك)</h2>
        <ol className="space-y-1 text-xs">
          {agents.map((a, i) => (
            <li key={a.id} className="flex items-baseline justify-between gap-2 border-b border-line py-1">
              <span>{i + 1}. {a.name}{!a.is_builtin && <span className="text-muted"> · من عندك</span>}</span>
              {!a.is_builtin && <button onClick={() => send({ action: "delete", id: a.id })} disabled={busy} className="btn">احذف</button>}
            </li>
          ))}
        </ol>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Builder /></AuthGuard>;
}
