// No saved pattern, and no ceiling.
//
// The owner's rule: every copy is written fresh, and a thousand copies must not be one idea in a
// thousand sentences. So each copy is given its own corner of the space — an angle, a segment and
// a kind of hook — and a copy that lands too close to one already written is dropped rather than
// stored twice.
import type { Copy } from "./guard";

export const ANGLES = [
  "السعر مقابل اللي بتاخديه",
  "الهدية",
  "الشياكة اليومية",
  "المقارنة بالساعات الغالية",
  "الثقة والدفع عند الاستلام",
  "الاسترجاع كطمأنة",
  "المناسبة (فرح/عيد/عيد ميلاد)",
  "التميز عن التقليدي",
  "السرعة في الطلب",
  "الفخر بالاختيار",
  "الوظيفة (إشعارات/صحة/خطوات)",
  "الندرة والعرض محدود",
];

export const SEGMENTS = [
  "بنت ٢٠–٢٨ بتشتري لنفسها",
  "أم بتشتري لنفسها ولأولادها",
  "بنت بتشتري هدية لصاحبتها",
  "راجل بيشتري هدية لمراته",
  "موظفة عايزة شكل محترم في الشغل",
  "طالبة جامعة بميزانية محدودة",
  "ست بتقارن الأسعار قبل ما تشتري",
  "حد اشترى قبل كده ورجع يشتري تاني",
];

export const HOOK_TYPES = [
  "سؤال مباشر",
  "اعتراض متوقع",
  "مفاجأة سعرية",
  "مشهد يومي",
  "مقارنة",
  "تحذير من التفويت",
  "شهادة عميل بصيغة عامة",
  "أمر لطيف",
];

export type Plan = { angle: string; segment: string; hookType: string };

/**
 * The corner of the space for copy number `index`. Stepping through all three lists at different
 * rates means neighbouring copies differ in at least two of the three, not one.
 */
export function planFor(index: number): Plan {
  return {
    angle: ANGLES[index % ANGLES.length]!,
    segment: SEGMENTS[Math.floor(index / ANGLES.length) % SEGMENTS.length]!,
    hookType: HOOK_TYPES[(index * 3 + Math.floor(index / SEGMENTS.length)) % HOOK_TYPES.length]!,
  };
}

export function planSlice(start: number, count: number): Plan[] {
  return Array.from({ length: count }, (_, i) => planFor(start + i));
}

const words = (text: string): Set<string> =>
  new Set(
    text
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => w.length > 2),
  );

/** Word overlap, 0 to 1. Two copies at 0.6 or more are the same idea in different words. */
export function similarity(a: string, b: string): number {
  const A = words(a);
  const B = words(b);
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared += 1;
  return shared / Math.min(A.size, B.size);
}

export const DUPLICATE_AT = 0.6;

/** True when this copy repeats one already written — same hook idea, or a body saying the same thing. */
export function isDuplicate(candidate: Copy, existing: Copy[]): boolean {
  for (const other of existing) {
    if (similarity(candidate.hook, other.hook) >= DUPLICATE_AT) return true;
    if (similarity(candidate.body, other.body) >= DUPLICATE_AT) return true;
  }
  return false;
}
