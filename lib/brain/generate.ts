// Filling the brain with the model, not with a form.
//
// The owner's rule: the site runs on the AI. So a field the page cannot quote is generated —
// an inference with its confidence and the evidence it stood on — and the person is never the
// default path. What the model must not do is invent a number: every value names what it was
// built from, and a low-confidence field is labelled an assumption rather than skipped.

export type FieldDef = { section_key: string; field_key: string; missing_question: string };
export type BrainValue = { field: string; value: string; tag: string; source: string | null };
export type Generated = { field: string; value: string; confidence: number; basis: string };

export function buildGenerationPrompt(defs: FieldDef[], brain: BrainValue[], productName: string): { system: string; prompt: string } {
  const system = [
    "انت محلل براند. بتستنتج حقول برين البراند من الأدلة المتاحة، وبترجّع JSON بس.",
    "قواعد صارمة: ممنوع تخترع رقم أو اسم مش موجود في الأدلة. لو الاستنتاج ضعيف، قول إنه ضعيف بالثقة المنخفضة.",
    "كل حقل: {\"field\":\"section.key\",\"value\":\"...\",\"confidence\":0-100,\"basis\":\"الأدلة اللي بنيت عليها، باقتباس قصير\"}.",
    "الـJSON: {\"fields\":[...]} بس، من غير أي كلام تاني. بالعامية المصرية في القيم، مفيش فصحى.",
  ].join("\n");

  const evidence = brain.filter((b) => b.value.trim()).map((b) => `- ${b.field}: ${b.value.slice(0, 220)} (${b.tag}${b.source ? ` — ${String(b.source).slice(0, 80)}` : ""})`);
  const wanted = defs.map((d) => `- ${d.section_key}.${d.field_key}: ${d.missing_question}`);

  const prompt = [
    `المنتج: ${productName}`,
    "",
    "الأدلة المسجلة من صفحات البراند نفسه:",
    evidence.length ? evidence.join("\n") : "(مفيش أدلة مسجلة)",
    "",
    "الحقول المطلوبة:",
    wanted.join("\n"),
    "",
    "رجّع JSON بمفاتيح الحقول دي بالظبط. أي حقل مش قادر تستنتجه من الأدلة، سيب قيمته فاضية وثقتك 0 واكتب في basis السبب.",
  ].join("\n");

  return { system, prompt };
}

export function parseGeneration(text: string, defs: FieldDef[]): { fields: Generated[]; error?: string } {
  const valid = new Set(defs.map((d) => `${d.section_key}.${d.field_key}`));
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return { fields: [], error: "الرد مش JSON." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return { fields: [], error: "الرد JSON مش صالح." };
  }
  const rows = (parsed as { fields?: unknown }).fields;
  if (!Array.isArray(rows)) return { fields: [], error: "الرد مفيهوش مفتاح fields." };

  const out: Generated[] = [];
  for (const raw of rows) {
    const row = raw as { field?: unknown; value?: unknown; confidence?: unknown; basis?: unknown };
    const field = String(row.field ?? "").trim();
    if (!valid.has(field)) continue;
    const value = String(row.value ?? "").trim();
    const confidenceRaw = Number(row.confidence);
    const confidence = Number.isFinite(confidenceRaw) ? Math.max(0, Math.min(100, Math.round(confidenceRaw))) : 0;
    const basis = String(row.basis ?? "").trim();
    // A value with no basis is the one thing not allowed: it would be a guess dressed as an
    // inference. An empty value is fine — that is the model saying it cannot tell.
    if (value && !basis) return { fields: out, error: `الحقل ${field} جه بقيمة من غير أساس — مرفوض.` };
    if (!value) continue;
    out.push({ field, value, confidence, basis });
  }
  return { fields: out };
}

export function tagFor(confidence: number): "INFERENCE" | "ASSUMPTION" {
  return confidence >= 50 ? "INFERENCE" : "ASSUMPTION";
}
