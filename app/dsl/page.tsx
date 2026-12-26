"use client";
// The DSL screen: the program as a person reads it, the prompt as a definition, and the exact calls
// the compiler produces for one step — including what it left out of the context package.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { programProblems, programSteps, renderProgram, type Program } from "@/lib/dsl/marketing";
import { promptProblems, renderPrompt, type PromptDef } from "@/lib/dsl/prompt";
import { compileStep } from "@/lib/dsl/compile";

const STARTER: Program = {
  name: "إطلاق منتج",
  variables: ["Brand", "Audience", "Offer", "Channel"],
  objects: [
    { id: "brand", kind: "brand" },
    { id: "market", kind: "market" },
    { id: "aud", kind: "audience" },
    { id: "comp", kind: "competitor" },
    { id: "off", kind: "offer" },
    { id: "cre", kind: "creative" },
    { id: "camp", kind: "campaign" },
  ],
  templates: [],
  workflows: [],
  instructions: [
    { id: "s1", action: "research", object: "market", updates: ["market.trends", "market.demand"] },
    { id: "s2", action: "research", object: "aud", updates: ["audience.segments", "audience.pains"] },
    { id: "s3", action: "analyze", object: "comp", updates: ["competitors.competitors"] },
    { id: "s4", action: "position", object: "brand", updates: ["strategy.positioning"] },
    { id: "s5", action: "generate", object: "off", updates: ["offers.offers"] },
    { id: "s6", action: "validate", object: "off", validates: ["off"] },
    { id: "s7", action: "generate", object: "cre", updates: ["creative.winning_hooks"] },
    { id: "s8", action: "validate", object: "cre", validates: ["cre"] },
    { id: "s9", action: "validate", object: "camp", validates: ["off", "cre"] },
    { id: "s10", action: "publish", object: "camp", updates: ["campaigns.campaigns"] },
  ],
};

const PROMPT: PromptDef = {
  id: "p-step",
  version: 1,
  sections: {
    role: "أنت خبير تسويق لـ{{Brand}}، بتشتغل بفريموركات مش برأي.",
    mission: "نفّذ الفعل المطلوب على الكائن المطلوب، واكتب الناتج في البراند برين.",
    context: "الجمهور: {{Audience}}. العرض: {{Offer}}. القناة: {{Channel}}.",
    inputs: "حزمة السياق اللي تحت، ومش مسموح تقرا غيرها.",
    constraints: "ممنوع اختراع أرقام أو مراجعات أو منافسين. المجهول MISSING.",
    reasoning: "ابدأ من الهدف، بعدين الدليل، بعدين البدائل، بعدين القرار.",
    instructions: "اكتب مخرج كامل، وكل ادعاء بوسمه ومصدره.",
    output_format: "JSON بالمفاتيح المذكورة في المهمة.",
    evaluation: "الاتساق · الدليل · الأثر على البزنس.",
    retry_rules: "لو التحقق فشل، أعد مرة واحدة بسبب مكتوب.",
  },
};

function DslPage() {
  const [brain, setBrain] = useState<Record<string, unknown>>({});
  const [stepId, setStepId] = useState("s5");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    if (!id) return;
    const sb = supabase();
    const fields = await sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", id).limit(500);
    if (fields.error) {
      setError(fields.error.message);
      return;
    }
    const map: Record<string, unknown> = {};
    for (const row of (fields.data ?? []) as { section_key: string; field_key: string; value: unknown }[]) {
      map[`${row.section_key}.${row.field_key}`] = row.value;
    }
    setBrain(map);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const steps = useMemo(() => programSteps(STARTER), []);
  const problems = useMemo(() => programProblems(STARTER), []);
  const promptIssues = useMemo(() => promptProblems(PROMPT, { variables: STARTER.variables }), []);
  const step = steps.find((s) => s.id === stepId) ?? steps[0]!;
  const compiled = useMemo(
    () => compileStep({ program: STARTER, step, prompt: PROMPT, brain, model: "openai/gpt-oss-120b" }),
    [step, brain],
  );
  const preview = useMemo(() => renderPrompt(PROMPT, { Brand: String(brain["company.brand_name"] ?? ""), Audience: String(brain["audience.persona"] ?? ""), Offer: String(brain["offers.offers"] ?? ""), Channel: String(brain["campaigns.campaigns"] ?? "") }), [brain]);

  return (
    <Shell title="لغة التسويق">
      {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
      <section className="card" style={{ marginBottom: 16 }}>
        <h2 className="text-lg font-semibold">البرنامج</h2>
        <p className="text-sm" style={{ color: problems.length ? "var(--destructive)" : "var(--ok, #0a7)" }}>
          {problems.length ? problems.map((p) => p.message).join(" · ") : "سليم: بيبدأ ببحث، كل فعل على كائن معلن، كل توليد بيكتب في البرين، ومفيش نشر من غير تحقق."}
        </p>
        <pre className="text-xs" style={{ whiteSpace: "pre-wrap", marginTop: 10, direction: "rtl" }}>{renderProgram(STARTER)}</pre>
      </section>

      <section className="card" style={{ marginBottom: 16 }}>
        <h2 className="text-lg font-semibold">البرومت كتعريف</h2>
        <p className="text-sm" style={{ color: promptIssues.length ? "var(--destructive)" : "var(--ok, #0a7)" }}>
          {promptIssues.length ? promptIssues.map((p) => p.message).join(" · ") : "١٠ أقسام كاملة، والمتغيرات معلنة."}
        </p>
        <p className="text-xs text-muted" style={{ marginTop: 6 }}>متغيرات مش متعبّية في البرين: {preview.missing_variables.length ? preview.missing_variables.join(" · ") : "مفيش"}</p>
      </section>

      <section className="card">
        <h2 className="text-lg font-semibold">المُصرِّف</h2>
        <div style={{ display: "flex", gap: 8, margin: "8px 0", flexWrap: "wrap" }}>
          {steps.map((s) => (
            <button key={s.id} className={s.id === step.id ? "btn" : "btn btn-quiet"} onClick={() => setStepId(s.id)}>
              {s.id} · {s.action}
            </button>
          ))}
        </div>
        <p className="text-sm">الموديل: {compiled.model} · تقدير التوكِنات: {compiled.tokenEstimate}</p>
        <p className="text-sm">حزمة السياق: {compiled.contextPackage.length} حقل · اتشال {compiled.dropped.length} حقل</p>
        {compiled.dropped.length > 0 && <p className="text-xs text-muted">اتشال: {compiled.dropped.slice(0, 12).join(" · ")}</p>}
        <p className="text-sm">أدوات متاحة: {compiled.toolCalls.length ? compiled.toolCalls.map((t) => t.name).join(" · ") : "مفيش"}</p>
        <pre className="text-xs" style={{ whiteSpace: "pre-wrap", marginTop: 10, direction: "rtl" }}>{compiled.developer}</pre>
        <pre className="text-xs" style={{ whiteSpace: "pre-wrap", marginTop: 10, direction: "rtl" }}>{compiled.task}</pre>
      </section>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <DslPage />
    </AuthGuard>
  );
}
