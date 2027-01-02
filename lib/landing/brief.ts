// A landing page built from a brief the merchant types, not from a campaign he never wrote.
//
// The rule that shapes this file: the page may only say what the brief says. A benefit line, an
// answer, a review or a customer count that nobody supplied is left as a visible placeholder with
// the reason, so the merchant fills it — an invented claim on a page selling his own product is his
// name on a lie. Copy that is not a claim (the headline) comes from the corpus library, and says
// which hook and which awareness stage it came from.
import { pickHook } from "../corpus";
import { SECTION_META_KEYS } from "./section-meta";

export type Values = Record<string, string | number | boolean | string[]>;

export type BriefOffer = {
  /** Anything the merchant says about delivery: «الشحن مجاني فوق ٥٠٠» or «٢-٤ أيام». */
  shipping?: string;
  /** Cash on delivery: true when the shop offers it, a sentence when he described it. */
  cod?: boolean | string;
  returns?: string;
  warranty?: string;
};

export type Brief = {
  productName: string;
  price: number;
  wasPrice?: number;
  audience?: string;
  angle?: string;
  /** One of the corpus awareness stages, when the merchant picked one. */
  awareness?: string;
  offer: BriefOffer;
  imageUrl?: string;
};

export type Placeholder = { key: string; label: string; why: string };

export type Assembly = {
  order: string[];
  values: Values;
  instances: Record<string, Values>;
  placeholders: Placeholder[];
  /** Where each written line came from, so a review of the page is a review of its sources. */
  sources: Array<{ key: string; from: "brief" | "corpus" | "default"; detail: string }>;
  /** Facts that were supplied but have no section of their own in this editor. */
  notes: string[];
};

export function validateBrief(brief: Partial<Brief>): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!String(brief.productName ?? "").trim()) missing.push("اسم المنتج");
  // NaN يعني «مفيش سعر مكتوب»، وصفر كان بيبقى نفس الحاجة في الفحص — والاتنين مش واحد في العرض.
  const price = Number(brief.price ?? NaN);
  if (!Number.isFinite(price) || price <= 0) missing.push("السعر");
  return { ok: missing.length === 0, missing };
}

const money = (value: number) => `${Math.round(value).toLocaleString("en-US")} جنيه`;

/** The offer facts as lines, in the merchant's own words, and only the ones he supplied. */
export function offerLines(offer: BriefOffer | undefined): Array<{ key: "shipping" | "cod" | "returns" | "warranty"; text: string }> {
  const out: Array<{ key: "shipping" | "cod" | "returns" | "warranty"; text: string }> = [];
  const shipping = String(offer?.shipping ?? "").trim();
  if (shipping) out.push({ key: "shipping", text: `الشحن: ${shipping}` });
  const cod = offer?.cod;
  if (cod === true) out.push({ key: "cod", text: "الدفع عند الاستلام متاح" });
  else if (typeof cod === "string" && cod.trim()) out.push({ key: "cod", text: `الدفع عند الاستلام: ${cod.trim()}` });
  const returns = String(offer?.returns ?? "").trim();
  if (returns) out.push({ key: "returns", text: `الاسترجاع: ${returns}` });
  const warranty = String(offer?.warranty ?? "").trim();
  if (warranty) out.push({ key: "warranty", text: `الضمان: ${warranty}` });
  return out;
}

/** The sections the generated page is made of, in the order a buyer reads them. */
export const BRIEF_ORDER = ["header", "hero", "features", "proof", "offer", "faq", "order", "footer"] as const;

const FAQ_FOR: Array<{ key: "shipping" | "cod" | "returns" | "warranty"; q: string }> = [
  { key: "shipping", q: "الشحن بياخد قد إيه؟" },
  { key: "cod", q: "أقدر أدفع عند الاستلام؟" },
  { key: "returns", q: "لو المنتج مش عاجبني، أرجّعه إزاي؟" },
  { key: "warranty", q: "فيه ضمان؟" },
];

/**
 * The page as the editor stores it: the section order plus the values it prints. Everything here is
 * derived from the brief or from the corpus; nothing is written by a model.
 */
export function assemblePage(brief: Brief, options: { index?: number } = {}): Assembly {
  const index = options.index ?? 0;
  const productName = String(brief.productName ?? "").trim();
  const price = Number(brief.price ?? NaN);
  const values: Values = {};
  const placeholders: Placeholder[] = [];
  const sources: Assembly["sources"] = [];
  const notes: string[] = [];

  // The headline is the one line that is copy rather than a claim, so it comes from the library.
  const pick = pickHook({ index, awareness: brief.awareness, segment: brief.audience });
  if (pick.hook?.text_ar) {
    values.t_headline = pick.hook.text_ar;
    sources.push({ key: "t_headline", from: "corpus", detail: `هوك ${pick.hook.id} · ${pick.hook.category}${pick.stage ? ` · وعي ${pick.stage}` : ""}` });
  } else {
    placeholders.push({ key: "t_headline", label: "العنوان الرئيسي", why: "مفيش هوك مناسب في المكتبة للحالة دي — اكتب العنوان بنفسك" });
  }

  // The sub-headline states the two facts the brief always has: the product and its price.
  if (productName && price > 0) {
    const was = Number(brief.wasPrice ?? NaN);
    values.t_subhead = `${productName} بـ${money(price)}${Number.isFinite(was) && was > price ? ` بدل ${money(was)}` : ""}`;
    sources.push({ key: "t_subhead", from: "brief", detail: "اسم المنتج والسعر" });
  }

  const lines = offerLines(brief.offer);
  lines.slice(0, 3).forEach((line, i) => {
    values[`t_b${i + 1}`] = line.text;
    sources.push({ key: `t_b${i + 1}`, from: "brief", detail: line.key });
  });
  for (let i = lines.length; i < 3; i += 1) {
    placeholders.push({ key: `t_b${i + 1}`, label: `ميزة ${i + 1}`, why: "مفيش فاكت متورّد يملاها — الشحن أو الاسترجاع أو الضمان" });
  }

  // The offer block prints what the merchant supplied. A number nobody supplied is never printed.
  if (price > 0) {
    const was = Number(brief.wasPrice ?? NaN);
    if (Number.isFinite(was) && was > price) values.showWasPrice = true;
  }
  const factLines = lines.map((line) => line.text).join(" · ");
  if (factLines) {
    values.t_closing = factLines;
    sources.push({ key: "t_closing", from: "brief", detail: "سطور العرض" });
  } else {
    placeholders.push({ key: "t_closing", label: "سطر العرض قبل الفوتر", why: "مفيش تفاصيل عرض متورّدة (شحن، استلام، استرجاع، ضمان)" });
  }

  // The FAQ asks only about facts the brief actually has; anything else is a question with no answer
  // in it, so it is left as a placeholder rather than answered from imagination.
  FAQ_FOR.forEach((row, i) => {
    const line = lines.find((entry) => entry.key === row.key);
    const n = i + 1;
    if (line) {
      values[`t_faq${n}q`] = row.q;
      values[`t_faq${n}a`] = line.text.replace(/^[^:]+:\s*/, "");
      sources.push({ key: `t_faq${n}a`, from: "brief", detail: row.key });
    } else {
      placeholders.push({ key: `t_faq${n}a`, label: `جواب سؤال ${n} (${row.q})`, why: "الفاكت ده مش متورّد في البريف — اكتبه أو شيل السؤال" });
    }
  });

  // Proof is the one block that cannot come from a brief at all: reviews and customer counts are
  // things the shop has, not things a form can make up.
  placeholders.push({ key: "proof", label: "الدليل الاجتماعي", why: "التقييمات وعدد العملاء مش حاجة البريف بيقولها — لازم تتكتب من بيانات المتجر" });

  if (brief.imageUrl) {
    notes.push("الصورة المرفوعة بتتحط في صور المنتج من تاب الصفحة، مش من البريف — الفتحة دي بتسيب الصور اللي عندك زي ما هي.");
  }
  notes.push("قسم المعرض مش قسم مستقل في المحرر ده: صور المنتج بتتعرض جوه الهيرو، فالصفحة المتولدة بتستخدمها زي ما هي.");

  const order = BRIEF_ORDER.filter((key) => (SECTION_META_KEYS as readonly string[]).includes(key) || key === "header" || key === "footer");

  return { order: [...order], values, instances: {}, placeholders, sources, notes };
}

/** The model's only job: turn supplied facts into a benefit line or an answer, never into a claim. */
export function buildBriefPrompt(brief: Brief, assembly: Assembly): { system: string; prompt: string } {
  const facts = offerLines(brief.offer).map((line) => `- ${line.key}: ${line.text}`);
  const system =
    "أنت كاتب صفحة هبوط. بتكتب من الحقائق اللي في البريف بس. ممنوع تمامًا تخترع رقم أو تقييم أو عدد عملاء أو ميزة مش مذكورة. " +
    "لو الحقيقة مش موجودة سيب النص فاضي (سلسلة فارغة) وماتحاولش تكملها. ردّك JSON بس.";
  const prompt = [
    `المنتج: ${brief.productName}`,
    Number.isFinite(Number(brief.price)) ? `السعر: ${money(Number(brief.price))}` : "السعر: (مش متورّد)",
    brief.audience ? `الجمهور: ${brief.audience}` : "الجمهور: (مش متورّد)",
    brief.angle ? `الزاوية: ${brief.angle}` : "الزاوية: (مش متورّدة)",
    "الحقائق المتورّدة:",
    facts.length ? facts.join("\n") : "- (مفيش حقائق عرض متورّدة)",
    "",
    `الخانات اللي محتاجة صياغة: ${assembly.placeholders.map((p) => p.label).join(" · ") || "(مفيش)"}`,
    "",
    'رجّع JSON بالشكل: {"benefits": ["..."], "faqs": [{"q": "...", "a": "..."}]}. أي حاجة مش من الحقائق سيبها "".',
  ].join("\n");
  return { system, prompt };
}

export function parseBriefAnswer(text: string): { benefits: string[]; faqs: Array<{ q: string; a: string }> } | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { benefits?: unknown; faqs?: unknown };
    const benefits = Array.isArray(parsed.benefits) ? parsed.benefits.filter((b): b is string => typeof b === "string" && b.trim() !== "") : [];
    const faqs = Array.isArray(parsed.faqs)
      ? parsed.faqs
          .filter((f): f is { q: string; a: string } => Boolean(f) && typeof (f as { q?: unknown }).q === "string" && typeof (f as { a?: unknown }).a === "string")
          .filter((f) => f.q.trim() !== "" && f.a.trim() !== "")
      : [];
    return { benefits, faqs };
  } catch {
    return null;
  }
}

/**
 * The model's lines are accepted only into the slots that were empty, and only when they do not add
 * a number the brief never mentioned. A filled slot keeps what the brief said.
 */
export function mergeAnswer(assembly: Assembly, answer: { benefits: string[]; faqs: Array<{ q: string; a: string }> }, brief: Brief): Assembly {
  const allowedNumbers = new Set(
    [brief.price, brief.wasPrice]
      .filter((value): value is number => Number.isFinite(Number(value)) && Number(value) > 0)
      .map((value) => String(Math.round(Number(value)))),
  );
  for (const match of JSON.stringify(brief.offer ?? {}).matchAll(/(\d[\d.,]*)/g)) {
    allowedNumbers.add(String(Number((match[1] ?? "").replace(/[,\s]/g, ""))));
  }
  const addsNumber = (text: string) => [...text.matchAll(/(\d[\d.,]*)/g)].some((m) => !allowedNumbers.has(String(Number((m[1] ?? "").replace(/[,\s]/g, "")))));

  const values: Values = { ...assembly.values };
  const placeholders = [...assembly.placeholders];
  const sources = [...assembly.sources];

  const benefitSlots = placeholders.filter((p) => /^t_b[1-6]$/.test(p.key)).map((p) => p.key);
  answer.benefits.slice(0, benefitSlots.length).forEach((text, i) => {
    if (addsNumber(text)) return;
    const key = benefitSlots[i];
    if (!key) return;
    values[key] = text.trim();
    sources.push({ key, from: "default", detail: "صياغة الموديل من فاكت متورّد" });
    const at = placeholders.findIndex((p) => p.key === key);
    if (at >= 0) placeholders.splice(at, 1);
  });

  const faqSlots = placeholders.filter((p) => /^t_faq\d+a$/.test(p.key)).map((p) => p.key);
  // A question already asked on the page is not asked twice: the model is not told which slot it is
  // filling, so it can hand back the shipping answer for the warranty slot. A duplicate pair reads
  // like a page that was assembled by a machine, and the slot stays empty for the merchant instead.
  const asked = new Set(
    Object.entries(values)
      .filter(([key]) => /^t_faq\d+q$/.test(key))
      .map(([, value]) => String(value).trim()),
  );
  answer.faqs.slice(0, faqSlots.length).forEach((row, i) => {
    if (addsNumber(row.a) || addsNumber(row.q)) return;
    if (asked.has(row.q.trim())) return;
    asked.add(row.q.trim());
    const key = faqSlots[i];
    if (!key) return;
    values[key] = row.a.trim();
    const qKey = key.replace(/a$/, "q");
    if (!values[qKey]) values[qKey] = row.q.trim();
    sources.push({ key, from: "default", detail: "صياغة الموديل من فاكت متورّد" });
    const at = placeholders.findIndex((p) => p.key === key);
    if (at >= 0) placeholders.splice(at, 1);
  });

  return { ...assembly, values, placeholders, sources };
}

/** A stable key for the cache: the same brief and the same copy library give the same page. */
export function briefCacheKey(brief: Brief): string {
  const normalized = {
    productName: String(brief.productName ?? "").trim(),
    // المفتاح بيتفرّق بين «مفيش سعر» و«سعر صفر»: الاتنين كانوا بيدّوا نفس الكاش.
    price: brief.price ?? null,
    wasPrice: brief.wasPrice ?? null,
    audience: String(brief.audience ?? "").trim(),
    angle: String(brief.angle ?? "").trim(),
    awareness: String(brief.awareness ?? "").trim(),
    offer: {
      shipping: String(brief.offer?.shipping ?? "").trim(),
      cod: brief.offer?.cod === true ? "true" : String(brief.offer?.cod ?? "").trim(),
      returns: String(brief.offer?.returns ?? "").trim(),
      warranty: String(brief.offer?.warranty ?? "").trim(),
    },
  };
  const text = JSON.stringify(normalized);
  // FNV-1a: short, stable, and enough to tell two briefs apart.
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `b${(h >>> 0).toString(36)}`;
}
