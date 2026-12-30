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
import { Badge, Banner, Button, Card, PageHeader } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";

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

// What the program and the prompt are called on the screen. The DSL itself keeps its own names —
// this is only how they are read out to a person.
const ACTION_LABELS: Record<string, string> = {
  research: "بحث",
  analyze: "تحليل",
  position: "تموضع",
  generate: "توليد",
  validate: "تحقق",
  publish: "نشر",
};

const VARIABLE_LABELS: Record<string, string> = {
  Brand: "البراند",
  Audience: "الجمهور",
  Offer: "العرض",
  Channel: "القناة",
};

const PROMPT: PromptDef = {
  id: "p-step",
  version: 1,
  sections: {
    role: "أنت خبير تسويق لـ{{Brand}}، بتشتغل بفريموركات مش برأي.",
    mission: "نفّذ الفعل المطلوب على الكائن المطلوب، واكتب الناتج في البراند برين.",
    context: "الجمهور: {{Audience}}. العرض: {{Offer}}. القناة: {{Channel}}.",
    inputs: "حزمة السياق اللي تحت، ومش مسموح تقرا غيرها.",
    constraints: "ممنوع اختراع أرقام أو مراجعات أو منافسين. اللي مش معروف يتكتب «مش معروف» بدل تخمينه.",
    reasoning: "ابدأ من الهدف، بعدين الدليل، بعدين البدائل، بعدين القرار.",
    instructions: "اكتب مخرج كامل، وكل ادعاء بوسمه ومصدره.",
    output_format: "JSON بالمفاتيح المذكورة في المهمة.",
    evaluation: "الاتساق · الدليل · الأثر على البزنس.",
    retry_rules: "لو التحقق فشل، أعد مرة واحدة بسبب مكتوب.",
  },
};

const codeBlock = {
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
  direction: "rtl",
  margin: 0,
  padding: "var(--space-4)",
  background: "var(--surface-sunken)",
  border: "1px solid var(--border-hair)",
  borderRadius: "var(--radius-field)",
  fontSize: "var(--text-xs)",
  lineHeight: 1.9,
  color: "var(--text-secondary)",
  maxHeight: 420,
  overflow: "auto",
} as const;

const line = { margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 } as const;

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
    <AuthGuard>
      <Shell title="لغة التسويق">
        <PageHeader
          eyebrow="الخطة"
          title="لغة التسويق"
          description="البرنامج زي ما بيتقرا، والبرومت كتعريف بعشرة أقسام، والنداء اللي المُصرِّف بيطلعه لخطوة واحدة — بالحقول اللي دخلت السياق واللي اتشالت منه."
          actions={
            <>
              <Badge tone={problems.length ? "error" : "success"}>{problems.length ? "البرنامج فيه مشاكل" : "البرنامج سليم"}</Badge>
              <Badge tone={promptIssues.length ? "error" : "success"}>{promptIssues.length ? "البرومت ناقص" : "البرومت كامل"}</Badge>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          <Banner tone="info" title="شاشة للمطوّرين">
            الصفحة دي بتعرض البرنامج والبرومت زي ما المُصرِّف بيقراهم بالظبط — الأسماء والمفاتيح هنا هي أسماء الشيفرة نفسها، مش نسخة معرّبة منها. القرار اليومي بيتاخد من شاشات البراند والتشغيل.
          </Banner>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          <Card title="البرنامج" description="الخطوات كترتيب منطقي: بحث، تحليل، تموضع، توليد، تحقق، نشر.">
            <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
              <Banner tone={problems.length ? "error" : "success"} title={problems.length ? "مشاكل في البرنامج" : "سليم"}>
                {problems.length
                  ? problems.map((problem) => problem.message).join(" · ")
                  : "بيبدأ ببحث، كل فعل على كائن معلن، كل توليد بيكتب في البرين، ومفيش نشر من غير تحقق."}
              </Banner>
              <pre style={codeBlock}>{renderProgram(STARTER)}</pre>
            </div>
          </Card>

          <Card title="البرومت كتعريف" description="الأقسام العشرة اللي أي مرحلة بتشتغل عليها.">
            <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
              <Banner tone={promptIssues.length ? "error" : "success"} title={promptIssues.length ? "ناقص" : "كامل"}>
                {promptIssues.length ? promptIssues.map((issue) => issue.message).join(" · ") : "عشرة أقسام كاملة، والمتغيرات معلنة."}
              </Banner>
              <p style={line}>
                {`متغيرات مش متعبّية في البرين: ${preview.missing_variables.length ? preview.missing_variables.map((name) => VARIABLE_LABELS[name] ?? "متغير").join(" · ") : "مفيش"}`}
              </p>
            </div>
          </Card>

          <Card title="المُصرِّف" description="اختار خطوة وشوف النداء اللي بيتولد منها بالظبط.">
            <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {steps.map((item, index) => (
                  <Button
                    key={item.id}
                    size="sm"
                    kind={item.id === step.id ? "primary" : "secondary"}
                    onClick={() => setStepId(item.id)}
                  >
                    {`خطوة ${toArabicDigits(String(index + 1))} · ${ACTION_LABELS[item.action] ?? "خطوة"}`}
                  </Button>
                ))}
              </div>

              <div style={{ display: "grid", gap: 6, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                <p style={line}>{`الموديل: ${compiled.model} · تقدير التوكِنات: ${toArabicDigits(String(compiled.tokenEstimate))}`}</p>
                <p style={line}>
                  {`حزمة السياق: ${toArabicDigits(String(compiled.contextPackage.length))} حقل · اتشال ${toArabicDigits(String(compiled.dropped.length))} حقل`}
                </p>
                <p style={line}>{`أدوات متاحة: ${compiled.toolCalls.length ? compiled.toolCalls.map((tool) => tool.name).join(" · ") : "مفيش"}`}</p>
              </div>

              {compiled.dropped.length > 0 ? (
                <p style={{ ...line, color: "var(--text-muted)" }}>
                  {`اتشال: ${compiled.dropped.slice(0, 12).join(" · ")}`}
                </p>
              ) : null}

              <pre style={codeBlock}>{compiled.developer}</pre>
              <pre style={codeBlock}>{compiled.task}</pre>
            </div>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <DslPage />
    </AuthGuard>
  );
}
