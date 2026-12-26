// Every word on the page that the merchant may want to write herself. The editor's "نصوص الصفحة"
// tab writes these keys; a key left empty keeps the page's own stored copy, so nothing is ever
// blanked by an untouched field.
import type { LandingCopy } from "./product";

export const COPY_FIELDS: Array<{ key: string; label: string; help?: string }> = [
  { key: "t_headline", label: "العنوان الرئيسي (الهيدلاين)" },
  { key: "t_subhead", label: "السطر الفرعي تحت العنوان" },
  { key: "t_cta", label: "نص زر الطلب (CTA)" },
  { key: "t_b1", label: "ميزة ١" },
  { key: "t_b2", label: "ميزة ٢" },
  { key: "t_b3", label: "ميزة ٣" },
  { key: "t_b4", label: "ميزة ٤" },
  { key: "t_b5", label: "ميزة ٥" },
  { key: "t_b6", label: "ميزة ٦" },
  { key: "t_faq1q", label: "سؤال ١" },
  { key: "t_faq1a", label: "جواب ١" },
  { key: "t_faq2q", label: "سؤال ٢" },
  { key: "t_faq2a", label: "جواب ٢" },
  { key: "t_faq3q", label: "سؤال ٣" },
  { key: "t_faq3a", label: "جواب ٣" },
  { key: "t_faq4q", label: "سؤال ٤" },
  { key: "t_faq4a", label: "جواب ٤" },
  { key: "t_closing", label: "سطر الإغلاق قبل الفوتر" },
];

export function applyCopyOverrides(slots: LandingCopy, source: Record<string, unknown>): LandingCopy {
  const read = (key: string): string => {
    const value = source[key];
    return typeof value === "string" ? value.trim() : "";
  };
  const next: LandingCopy = {
    ...slots,
    benefits: [...(slots.benefits ?? [])],
    faqs: (slots.faqs ?? []).map((item) => ({ ...item })),
    ctas: [...(slots.ctas ?? [])],
  };

  const headline = read("t_headline");
  if (headline) next.headline = headline;
  const subhead = read("t_subhead");
  if (subhead) next.subhead = subhead;
  const cta = read("t_cta");
  if (cta) next.ctas[0] = cta;
  const closing = read("t_closing");
  if (closing) next.closing = closing;

  for (let i = 1; i <= 6; i += 1) {
    const value = read(`t_b${i}`);
    if (!value) continue;
    while (next.benefits.length < i) next.benefits.push("");
    next.benefits[i - 1] = value;
  }

  for (let i = 1; i <= 4; i += 1) {
    const q = read(`t_faq${i}q`);
    const a = read(`t_faq${i}a`);
    if (!q && !a) continue;
    while (next.faqs.length < i) next.faqs.push({ q: "", a: "" });
    const current = next.faqs[i - 1] ?? { q: "", a: "" };
    next.faqs[i - 1] = { q: q || current.q, a: a || current.a };
  }
  // A question without an answer is not a FAQ: it is dropped instead of shipped half-written.
  next.faqs = next.faqs.filter((item) => item.q.trim() !== "" && item.a.trim() !== "");
  return next;
}
