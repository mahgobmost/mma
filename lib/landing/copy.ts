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
  const texts: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (!key.startsWith("x_") || typeof value !== "string" || !value.trim()) continue;
    // Only the first underscore separates the group from the key: the rest belong to the key.
    const raw = key.slice(2);
    const cut = raw.indexOf("_");
    texts[cut < 0 ? raw : `${raw.slice(0, cut)}.${raw.slice(cut + 1)}`] = value.trim();
  }
  if (Object.keys(texts).length) next.texts = { ...(next.texts ?? {}), ...texts };

  // A question without an answer is not a FAQ: it is dropped instead of shipped half-written.
  next.faqs = next.faqs.filter((item) => item.q.trim() !== "" && item.a.trim() !== "");
  return next;
}

/** Every word the renderer would otherwise hardcode, with the string it ships today as the default. */
export const PAGE_TEXT_GROUPS: Array<{ key: string; label: string }> = [
  { key: "header", label: "الهيدر" },
  { key: "hero", label: "الهيرو" },
  { key: "features", label: "المميزات والعلبة" },
  { key: "proof", label: "التقييمات" },
  { key: "faq", label: "الأسئلة" },
  { key: "form", label: "الفورم" },
  { key: "shipping", label: "الشحن والسياسات" },
  { key: "footer", label: "الفوتر والشريط" },
];

export const PAGE_TEXTS: Array<{ key: string; group: string; label: string; value: string }> = [
  { key: "header.shipping_line", group: "header", label: "سطر الشحن في الهيدر", value: "شحن مجاني لكل المحافظات." },
  { key: "header.delivery_line", group: "header", label: "سطر التوصيل", value: "التوصيل في ٢–٥ أيام عمل." },
  { key: "header.cod_line", group: "header", label: "سطر الدفع عند الاستلام", value: "الدفع عند الاستلام والمعاينة قبل الدفع." },
  { key: "header.return_line", group: "header", label: "سطر الاستبدال", value: "استبدال واسترجاع خلال ١٤ يوم من الاستلام." },
  { key: "hero.prev", group: "hero", label: "زر السابق في السلايدر", value: "السابق" },
  { key: "hero.next", group: "hero", label: "زر التالي في السلايدر", value: "التالي" },
  { key: "hero.slide", group: "hero", label: "وصف السلايد للقارئ الشاشي", value: "سلايد {n}" },
  { key: "hero.rating", group: "hero", label: "سطر التقييم", value: "⭐ {value} من ٥ · {count} تقييمات على المتجر" },
  { key: "hero.stock", group: "hero", label: "سطر المخزون", value: "فاضل {stock} قطعة" },
  { key: "features.title", group: "features", label: "عنوان المميزات", value: "ليه {name}" },
  { key: "features.box_title", group: "features", label: "عنوان قسم العلبة", value: "إيه اللي بتاخديه" },
  { key: "features.in_box", group: "features", label: "لابل «في العلبة»", value: "في العلبة" },
  { key: "features.with_order", group: "features", label: "لابل «مع الطلب»", value: "مع الطلب" },
  { key: "features.specs_title", group: "features", label: "عنوان المواصفات", value: "المواصفات" },
  { key: "details.what_title", group: "features", label: "عنوان بلوك المميزات", value: "المميزات" },
  { key: "details.how_title", group: "features", label: "عنوان «إزاي بياخده»", value: "إزاي بياخده" },
  { key: "details.howto", group: "features", label: "خطوات الاستخدام (سطر لكل خطوة — فاضي = القسم مايظهرش)", value: "" },
  { key: "details.box_title", group: "features", label: "عنوان «إيه اللي في العلبة»", value: "إيه اللي في العلبة" },
  { key: "details.warranty_title", group: "features", label: "عنوان «الضمان والاستبدال»", value: "الضمان والاستبدال" },
  { key: "proof.quote_title", group: "proof", label: "عنوان قسم الاقتباس", value: "أكتر حاجة بتتقال" },
  { key: "proof.reviews_title", group: "proof", label: "عنوان التقييمات", value: "تقييمات المتجر" },
  { key: "proof.empty", group: "proof", label: "نص «لسه مفيش تقييمات»", value: "لسه مفيش تقييمات على المتجر — القسم ده بيظهر لما يكون فيه تقييم حقيقي على صفحة المنتج." },
  { key: "proof.trust_title", group: "proof", label: "عنوان الضمان والثقة", value: "الضمان والثقة" },
  { key: "video.title", group: "features", label: "عنوان قسم الفيديو", value: "شوفي المنتج عن قرب" },
  { key: "video.line", group: "features", label: "سطر تحت عنوان الفيديو", value: "فيديو حقيقي للمنتج، من غير مونتاج." },
  { key: "video.badge", group: "features", label: "شارة على الفيديو", value: "فيديو حقيقي للمنتج" },
  { key: "float.cta", group: "footer", label: "نص الزر العايم", value: "اطلبي العبوة دلوقتي" },
  { key: "faq.title", group: "faq", label: "عنوان الأسئلة", value: "أسئلة بتتكرر" },
  { key: "form.order_title", group: "form", label: "عنوان قسم الطلب", value: "اطلبي {name}" },
  { key: "form.name", group: "form", label: "لابل الاسم", value: "الاسم" },
  { key: "form.phone", group: "form", label: "لابل الموبايل", value: "الموبايل" },
  { key: "form.gov", group: "form", label: "لابل المحافظة", value: "المحافظة" },
  { key: "form.gov_placeholder", group: "form", label: "اختيار المحافظة الفاضي", value: "اختاري" },
  { key: "form.address", group: "form", label: "لابل العنوان", value: "العنوان بالتفصيل" },
  { key: "form.bundle", group: "form", label: "لابل العرض/الباقة", value: "العرض" },
  { key: "form.coupon", group: "form", label: "لابل كود الخصم", value: "كود خصم (اختياري)" },
  { key: "form.qty", group: "form", label: "لابل الكمية", value: "الكمية" },
  { key: "form.notes", group: "form", label: "لابل الملاحظات", value: "ملاحظات (اختياري)" },
  { key: "form.shipping", group: "form", label: "لابل سطر الشحن", value: "الشحن" },
  { key: "form.ship_unknown", group: "form", label: "الشحن لما المحافظة مش متحددة", value: "بيتحسب بعد اختيار المحافظة" },
  { key: "form.ship_free", group: "form", label: "الشحن لما يكون مجاني", value: "مجاني" },
  { key: "form.err_name", group: "form", label: "خطأ الاسم", value: "اكتبي اسمك." },
  { key: "form.err_phone", group: "form", label: "خطأ الموبايل", value: "رقم الموبايل لازم ١١ رقم ويبدأ بـ010 أو 011 أو 012 أو 015." },
  { key: "form.err_gov", group: "form", label: "خطأ المحافظة", value: "اختاري المحافظة." },
  { key: "form.err_address", group: "form", label: "خطأ العنوان", value: "العنوان بالتفصيل لازم ١٠ حروف على الأقل." },
  { key: "form.err_qty", group: "form", label: "خطأ الكمية", value: "الكمية ١ على الأقل." },
  { key: "form.coupon_placeholder", group: "form", label: "نص مكان كود الخصم", value: "لو معاكي كود" },
  { key: "form.total", group: "form", label: "لابل الإجمالي", value: "الإجمالي" },
  { key: "form.step1", group: "form", label: "عنوان الخطوة ١", value: "١ · بياناتك" },
  { key: "form.step2", group: "form", label: "عنوان الخطوة ٢", value: "٢ · التأكيد" },
  { key: "form.next", group: "form", label: "زر الخطوة التالية", value: "التالي" },
  { key: "form.cod_note", group: "form", label: "سطر الدفع تحت الفورم", value: "الدفع عند الاستلام — بتشوفيها قبل ما تدفعي" },
  { key: "form.free_shipping", group: "form", label: "إضافة الشحن المجاني", value: " · شحن مجاني" },
  { key: "shipping.policy_title", group: "shipping", label: "عنوان قسم الشحن والسياسات", value: "الشحن والسياسات" },
  { key: "shipping.policy_title_alt", group: "shipping", label: "عنوان قسم «قبل ما تطلبي»", value: "قبل ما تطلبي" },
  { key: "footer.whatsapp", group: "footer", label: "زرار واتساب", value: "واتساب" },
  { key: "badge.demo", group: "header", label: "شارة النموذج التوضيحي", value: "نموذج توضيحي — مش للبيع" },
  { key: "form.err_name_phone", group: "form", label: "رسالة: ناقص اسم أو موبايل", value: "اكتبي الاسم والموبايل الأول." },
  { key: "form.err_all", group: "form", label: "رسالة: ناقص بيانات", value: "كمّلي الاسم والموبايل والمحافظة والعنوان." },
  { key: "form.sending", group: "form", label: "رسالة: بنبعت الطلب", value: "بنبعت طلبك…" },
  { key: "form.done_title", group: "form", label: "رسالة: وصلنا طلبك", value: "وصلنا طلبك ✅" },

  { key: "form.after", group: "form", label: "جملة ما بعد الإرسال", value: "هنكلمك على {phone} لتأكيد العنوان. بعد التأكيد بيوصلك خلال ٢-٤ أيام، والدفع عند الاستلام." },

  { key: "form.order_no", group: "form", label: "نص رقم الطلب", value: "رقم الطلب:" },  { key: "form.failed", group: "form", label: "رسالة: الطلب فشل", value: "مقدرناش نسجّل الطلب — جرّبي تاني." },
  { key: "form.offline", group: "form", label: "رسالة: النت واقع", value: "النت واقع عندك — جرّبي تاني بعد شوية." },
  { key: "form.bundle_default", group: "form", label: "لابل الباقة الافتراضي", value: "باقة" },
  // The one word on the form the merchant could not reach: the submit button took its label from
  // the CTA bank, so «نص زر الطلب» had no field. Empty means «keep the CTA bank's label», so every
  // page published before this keeps the words it has.
  { key: "form.submit", group: "form", label: "نص زر الطلب", value: "" },
];

export const pageTextDefaults: Record<string, string> = Object.fromEntries(PAGE_TEXTS.map((item) => [item.key, item.value]));

/** A page text: the merchant's words when she wrote any, the shipped string otherwise. */
export function pageText(copy: LandingCopy, key: string, vars?: Record<string, string | number>): string {
  let text = (copy.texts?.[key] ?? "").trim() || pageTextDefaults[key] || "";
  if (vars) for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value));
  return text;
}
