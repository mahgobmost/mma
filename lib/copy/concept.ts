// The idea before the words, and the idea is judged before a single line is written.
//
// The owner's note was that every copy was telling the same story in different words: price, cash
// on delivery, returns. That is a catalogue, not advertising. So a copy starts as a concept with a
// reason — why it fits this segment at this awareness stage, which objection it breaks, and what is
// expected to happen — and an idea that is weak, repeated or off-segment is dropped before the
// writing, not after.
import { clicheHits } from "../skills/library";

export type Concept = { key: string; title: string; shape: string; when: string };

export const CONCEPTS: Concept[] = [
  { key: "scene", title: "مشهد", shape: "لحظة محددة بتحصل في يومها", when: "لما المنتج بيتلبس/بيتستخدم قدام ناس" },
  { key: "objection", title: "اعتراض", shape: "بتقول اللي في دماغها الأول وبعدين ترد", when: "جمهور متردد" },
  { key: "comparison", title: "مقارنة", shape: "ده مقابل ده، بالنتيجة", when: "لما السعر هو المحرك" },
  { key: "story", title: "قصة", shape: "حد اشترى وحصل إيه", when: "إثبات اجتماعي بسيط" },
  { key: "pov", title: "POV", shape: "إنت في الموقف، بتشوف بعينها", when: "فيديو وسوشيال" },
  { key: "shock", title: "صدمة رقمية", shape: "رقم من مصدره يقلب التوقع", when: "رقم متاح ومصدره موثوق" },
  { key: "irony", title: "سخرية", shape: "تريقة على العادة الغلط", when: "جمهور شبابي" },
  { key: "status", title: "مكانة", shape: "اللي حواليك هيسألوك منين", when: "المنتج بيتشاف" },
  { key: "warning", title: "تحذير", shape: "خسارة لو ماعملش دلوقتي", when: "عرض بوقت أو كمية" },
  { key: "existential", title: "سؤال وجودي", shape: "سؤال أكبر من المنتج بيفتح التفكير", when: "جمهور واعي وبطيء القرار" },
];

/** Lines that make a copy sound like every other copy. One per copy at most. */
export const BANNED_PHRASES = ["اطلبيها دلوقتي", "الدفع عند الاستلام", "خصم ٥٠ جنيه", "لفترة محدودة", "الكمية محدودة", "لا تفوتي الفرصة"];

export type Idea = {
  concept: string;
  /** The idea in one line, before any copy is written. */
  line: string;
  whyFits: string;
  breaksObjection: string;
  expected: string;
};

/** A concept that fits this segment and awareness stage, chosen from the corpus, not at random. */
export function conceptFor(segmentKey: string, awareness: string | undefined, index: number): Concept {
  const byAwareness: Record<string, string[]> = {
    unaware: ["curiosity", "story", "irony"],
    problem_aware: ["scene", "objection", "story"],
    solution_aware: ["comparison", "objection", "pov"],
    product_aware: ["status", "story", "warning"],
    most_aware: ["warning", "shock", "comparison"],
  };
  const preferred = awareness ? byAwareness[awareness] ?? [] : [];
  const ordered = preferred.length
    ? [...CONCEPTS.filter((c) => preferred.includes(c.key)), ...CONCEPTS.filter((c) => !preferred.includes(c.key))]
    : CONCEPTS;
  const offset = segmentKey.length % ordered.length;
  return ordered[(index + offset) % ordered.length]!;
}

/**
 * Whether an idea is worth writing. A weak idea is dropped here, so the writing is never spent on
 * it: an empty line, a repeat of an idea already used in this batch, or one that names no objection
 * and no expected outcome.
 */
export function judgeIdea(idea: Idea, used: Idea[]): { ok: boolean; reason?: string } {
  if (!idea.line.trim()) return { ok: false, reason: "فكرة من غير سطر" };
  if (!idea.whyFits.trim()) return { ok: false, reason: "مفيش سبب إنها تنفع للشريحة دي" };
  if (!idea.breaksObjection.trim()) return { ok: false, reason: "مش قافلة اعتراض" };
  if (!idea.expected.trim()) return { ok: false, reason: "مفيش توقع محدد" };
  const words = new Set(idea.line.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2));
  for (const other of used) {
    const theirs = new Set(other.line.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2));
    let shared = 0;
    for (const w of words) if (theirs.has(w)) shared += 1;
    const overlap = words.size ? shared / Math.min(words.size, theirs.size || 1) : 0;
    if (overlap >= 0.5) return { ok: false, reason: "فكرة مكررة في نفس الدفعة" };
  }
  return { ok: true };
}

export type StyleShape = { length: "short" | "mid" | "long"; opening: string; closing: string };

/**
 * The shape of a copy, read from the words themselves. The first version only saw punctuation, so
 * every copy came back "تصريح" with a CTA that ended without a full stop — one shape for the whole
 * batch. This reads the opening form and the kind of action the CTA asks for, which is what a
 * reader actually feels as variety.
 */
export function styleShape(copy: { hook: string; body: string; cta: string }): StyleShape {
  const chars = copy.hook.length + copy.body.length + copy.cta.length;
  const length = chars < 160 ? "short" : chars < 320 ? "mid" : "long";
  const hook = copy.hook.trim();
  const opening = hook.endsWith("؟")
    ? "سؤال"
    : /^(ليه|إزاي|امتى|مين|فين|هل|كام|ايه|إيه)/.test(hook)
      ? "سؤال"
      : /^(لو|عندك|بتفكر|بتدور|بتقول|عايز|عاوز|تخيل|فكر)/.test(hook)
        ? "افتراض"
        : /^(بلاش|مات|متشتريش|خد بالك|احترس|الحذر)/.test(hook)
          ? "تحذير"
          : /(أرخص|ارخص|أغلى|اغلى|بدل ما|مقابل|أحسن من|احسن من)/.test(hook)
            ? "مقارنة"
            : /^(بعتت|اشتريت|جربت|رجع|حكت|قالت|واحد|واحدة|حد)/.test(hook)
              ? "قصة"
              : hook.endsWith("!")
                ? "تعجب"
                : "تصريح";
  const cta = copy.cta.trim();
  const closing = /(اطلب|اشتري|احجز|خد|اطلبي|اشتريها)/.test(cta)
    ? "طلب"
    : /(اكتب|رد|ابعت|قول|سيب|شارك|كومنت)/.test(cta)
      ? "تفاعل"
      : /(اضغط|اللينك|الرابط|لينك|البايو|دوس)/.test(cta)
        ? "لينك"
        : /(شوف|اعرف|اتفرج|اسأل|كلم)/.test(cta)
          ? "استكشاف"
          : "ناقصة";
  return { length, opening, closing };
}

export function fingerprint(copy: { hook: string; body: string; cta: string }): string {
  const s = styleShape(copy);
  return `${s.length}|${s.opening}|${s.closing}`;
}

export function styleDiversity(copies: Array<{ hook: string; body: string; cta: string }>): { distinct: number; total: number; ratio: number; worstShape: string; worstShare: number } {
  const counts = new Map<string, number>();
  for (const copy of copies) counts.set(fingerprint(copy), (counts.get(fingerprint(copy)) ?? 0) + 1);
  const total = copies.length || 1;
  let worstShape = "";
  let worst = 0;
  for (const [key, count] of counts) if (count > worst) { worst = count; worstShape = key; }
  return { distinct: counts.size, total: copies.length, ratio: Math.round((counts.size / total) * 100) / 100, worstShape, worstShare: Math.round((worst / total) * 100) / 100 };
}

export const DIVERSITY_MIN = 0.5;
export const SHAPE_SHARE_MAX = 0.25;

export function bannedPhrases(text: string): string[] {
  const fromLibrary = clicheHits(text).map((c) => c.cliche_ar);
  return Array.from(new Set([...fromLibrary, ...BANNED_PHRASES.filter((p) => text.includes(p))]));
}

export function clicheShare(copies: Array<{ hook: string; body: string; cta: string }>): { phrase: string; share: number }[] {
  const total = copies.length || 1;
  const counts = new Map<string, number>();
  for (const copy of copies) for (const phrase of bannedPhrases(`${copy.hook} ${copy.body} ${copy.cta}`)) counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
  return Array.from(counts.entries()).map(([phrase, count]) => ({ phrase, share: Math.round((count / total) * 100) / 100 })).sort((a, b) => b.share - a.share);
}
