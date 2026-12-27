// Ready copies for each section type, written for an Egyptian shopkeeper who sells cash on delivery.
//
// What this file is, and what it is not:
//   * every line here is a **suggestion** — `origin: "suggested"`, `editable: true` — and the editor
//     must show it as one. Nothing here is ever presented as the store's own words;
//   * no copy carries a number. A price, a discount, a stock count, a delivery window and a return
//     period all come from the store's own product data at render time, so a copy can never state a
//     figure the shop does not state. Where a sentence genuinely needs a fact we do not hold (a
//     return period, a name), the copy leaves `FILL_IN` — four underscores — for the merchant to
//     replace. A blank is honest; an invented number is not;
//   * no copy invents social proof. There is no customer count, no star rating and no testimonial in
//     this file: the review copies are empty frames («____» — اسم العميل) that hold a real customer's
//     own words once the merchant pastes them.
//
// It imports one type and nothing else, so the editor's browser bundle can read the library without
// dragging the page builder or a database client in behind it.

import type { SectionKey } from "./section-keys";

/** The merchant's marker for a fact only she holds. Four underscores, so it reads as a gap on screen. */
export const FILL_IN = "____";

/** Shown above the library in the editor. The copies are ours; the shop's words are the shop's. */
export const COPY_LIBRARY_NOTICE = "نسخ مقترحة مننا — عدّليها قبل النشر. الأرقام والتقييمات بتتجيب من بيانات المتجر، مش من هنا.";

export type CopyKind =
  /** A section heading. */
  | "title"
  /** A line of body text under a heading or a feature. */
  | "line"
  /** A question with its answer. */
  | "faq"
  /** A short line under a category name. */
  | "blurb"
  /** A caption under a picture or a slide. */
  | "caption"
  /** An empty frame that holds a real customer's own words. */
  | "frame";

export type SectionCopy = {
  /** Stable and unique: `<section>.<kind>.<n>`. The editor keeps the merchant's edits by this id. */
  id: string;
  section: SectionKey;
  kind: CopyKind;
  /** The row's name in the editor's list, in the merchant's own words. */
  label: string;
  /** The words that go on the page. */
  text: string;
  /** The answer, for a `faq` copy only. A question without one is not a copy a merchant can paste. */
  answer?: string;
  /** `suggested` is ours; `saved` is her own sentence kept for reuse. Both are editable. */
  origin: "suggested" | "saved";
  /** Always true: every copy is the merchant's to change. */
  editable: true;
  /** True when the copy carries `FILL_IN` and cannot be published until she fills it. */
  fillIn: boolean;
};

type Draft = { kind: CopyKind; label: string; text: string; answer?: string };

const copy = (section: SectionKey, index: number, draft: Draft): SectionCopy => ({
  id: `${section}.${draft.kind}.${index}`,
  section,
  kind: draft.kind,
  label: draft.label,
  text: draft.text,
  ...(draft.answer === undefined ? {} : { answer: draft.answer }),
  origin: "suggested",
  editable: true,
  fillIn: draft.text.includes(FILL_IN) || (draft.answer ?? "").includes(FILL_IN),
});

const build = (section: SectionKey, drafts: Draft[]): SectionCopy[] => drafts.map((draft, i) => copy(section, i + 1, draft));

const faq = (label: string, text: string, answer: string): Draft => ({ kind: "faq", label, text, answer });
const title = (label: string, text: string): Draft => ({ kind: "title", label, text });
const line = (label: string, text: string): Draft => ({ kind: "line", label, text });
const blurb = (label: string, text: string): Draft => ({ kind: "blurb", label, text });
const caption = (label: string, text: string): Draft => ({ kind: "caption", label, text });
const frame = (label: string, text: string): Draft => ({ kind: "frame", label, text });

/**
 * The library, one row per section type. `html` is deliberately empty: it holds the merchant's own
 * code, and a suggested snippet of code is exactly the kind of copy that could smuggle in a claim.
 */
export const SECTION_COPY_LIBRARY: Record<SectionKey, SectionCopy[]> = {
  hero: build("hero", [
    title("عنوان: وصل جديد", "وصل جديد ومختار بعناية"),
    title("عنوان: عرض الأسبوع", "عرض الأسبوع"),
    title("عنوان: بتشوفيها قبل ما تدفعي", "بتشوفيها قبل ما تدفعي"),
    title("عنوان: كل اللي محتاجه", "كل اللي محتاجه في حاجة واحدة"),
    line("سطر: شحن ودفع", "شحن لكل المحافظات والدفع عند الاستلام"),
    line("سطر: معاينة", "بتفتحي الطلب قدام المندوب وتتفرجي عليه الأول"),
    line("سطر: طلب سهل", "اكتبي اسمك ورقمك وهنكلمك نأكد الطلب"),
    line("سطر: اختيارك", "اختاري اللي يناسبك وإحنا نوصله لحد باب البيت"),
  ]),
  // The offer block owns no text field: its labels come from the merchant's own packages and their
  // prices, so a suggested sentence here would be a control with nowhere to go. No copies.
  offer: [],
  products: build("products", [
    title("عنوان: منتجات تانية", "منتجات تانية"),
    title("عنوان: الأكثر طلبًا", "الأكثر طلبًا"),
    title("عنوان: كل المنتجات", "كل المنتجات"),
    title("عنوان: وصل حديثًا", "وصل حديثًا"),
  ]),
  productList: build("productList", [
    title("عنوان: كل المنتجات", "كل المنتجات"),
    title("عنوان: منتجات المتجر", "منتجات المتجر"),
    title("عنوان: اختاري من القايمة", "اختاري من القايمة"),
    title("عنوان: الأكثر طلبًا", "الأكثر طلبًا"),
  ]),
  featured: build("featured", [
    title("عنوان: مختارة ليكي", "مختارة ليكي"),
    title("عنوان: الأكثر طلبًا", "الأكثر طلبًا"),
    title("عنوان: عروض", "عروض"),
    title("عنوان: جديد", "جديد"),
  ]),
  categories: build("categories", [
    title("عنوان: تصفحي الأقسام", "تصفحي الأقسام"),
    title("عنوان: اختاري القسم", "اختاري القسم"),
    blurb("وصف: اختاري اللي يناسبك", "اختاري اللي يناسبك"),
    blurb("وصف: أساسيات يومية", "أساسيات يومية"),
    blurb("وصف: هدايا صغيرة", "هدايا صغيرة"),
    blurb("وصف: جديد الموسم", "جديد الموسم"),
    blurb("وصف: تشكيلة مختارة", "تشكيلة مختارة"),
    blurb("وصف: الأكثر طلبًا", "الأكثر طلبًا"),
  ]),
  video: build("video", [
    title("عنوان: شوفي المنتج", "شوفي المنتج وهو بيتحرك"),
    line("سطر: فيديو قصير", "فيديو قصير للمنتج نفسه"),
    line("سطر: الحجم على الطبيعة", "شوفي الحجم على الطبيعة"),
    caption("تعليق: التفاصيل", "شوفي التفاصيل من قريب"),
  ]),
  image: build("image", [
    caption("تعليق: من قريب", "الشكل من قريب"),
    caption("تعليق: الحجم", "الحجم على الطبيعة"),
    caption("تعليق: اللي في العلبة", "كل حاجة بتوصلك في العلبة"),
    caption("تعليق: التفاصيل", "التفاصيل"),
  ]),
  slider: build("slider", [
    caption("تعليق: من قريب", "من قريب"),
    caption("تعليق: من الجنب", "من الجنب"),
    caption("تعليق: الحجم", "الحجم"),
    caption("تعليق: الاستخدام", "مع الاستخدام"),
  ]),
  features: build("features", [
    title("عنوان: ليه المنتج ده", "ليه المنتج ده"),
    title("عنوان: المميزات", "المميزات"),
    line("ميزة: توصيل للبيت", "بيوصلك لحد باب البيت"),
    line("ميزة: معاينة", "بتفتحي الطلب وتتفرجي عليه الأول"),
    line("ميزة: دفع عند الاستلام", "الدفع لما تستلمي"),
    line("ميزة: استبدال", "لو مش عاجبتك ترجعيها"),
    line("ميزة: تأكيد", "بنكلمك قبل الشحن نأكد الطلب"),
    line("ميزة: كمية", "تختاري الكمية اللي تناسبك"),
  ]),
  html: [],
  text: build("text", [
    title("عنوان: عن المنتج", "كل اللي محتاجة تعرفه عن المنتج"),
    title("عنوان: الاستخدام", "طريقة الاستخدام"),
    title("عنوان: العناية", "العناية بالمنتج"),
    title("عنوان: المقاس والخامة", "المقاس والخامة"),
  ]),
  box: build("box", [
    title("عنوان: إيه اللي بتاخديه", "إيه اللي بتاخديه"),
    line("في العلبة: المنتج", "المنتج نفسه"),
    line("في العلبة: العلبة", "العلبة الأصلية"),
    line("في العلبة: الوصف", "كل حاجة مكتوبة في وصف المنتج"),
    line("في العلبة: دليل الاستخدام", "دليل الاستخدام لو موجود"),
  ]),
  specs: build("specs", [
    title("عنوان: المواصفات", "المواصفات"),
    title("عنوان: التفاصيل", "التفاصيل"),
    line("لابل: المقاسات", "المقاسات"),
    line("لابل: الخامة", "الخامة"),
    line("لابل: الاستخدام", "الاستخدام"),
    line("لابل: العناية", "العناية"),
  ]),
  proof: build("proof", [
    title("عنوان: آراء العملاء", "آراء العملاء"),
    title("عنوان: بعد الاستلام", "بعد الاستلام"),
    frame("إطار: اسم العميل والمحافظة", `«${FILL_IN}» — اسم العميل، المحافظة`),
    frame("إطار: كلام العميل", `«${FILL_IN}» — رأي العميل زي ما كتبه`),
    frame("إطار: من الواتس", `«${FILL_IN}» — رسالة وصلتنا على الواتس`),
    frame("إطار: بعد الاستخدام", `«${FILL_IN}» — بعد الاستخدام`),
    frame("إطار: من صفحة المنتج", `«${FILL_IN}» — من مراجعة على صفحة المنتج`),
    frame("إطار: تقييم بعد الاستلام", `«${FILL_IN}» — تقييم العميل بعد ما استلم`),
  ]),
  trust: build("trust", [
    title("عنوان: تطمني قبل ما تطلبي", "تطمني قبل ما تطلبي"),
    line("ثقة: دفع عند الاستلام", "الدفع عند الاستلام"),
    line("ثقة: معاينة", "معاينة قبل الدفع"),
    line("ثقة: شحن", "شحن لكل المحافظات"),
    line("ثقة: استبدال", "استبدال لو مش عاجبك"),
    line("ثقة: تأكيد", "بنكلمك قبل الشحن"),
    line("ثقة: سعر واضح", "السعر على الصفحة زي ما هو على الفاتورة"),
  ]),
  order: build("order", [
    title("عنوان: اطلبي دلوقتي", "اطلبي دلوقتي"),
    line("سطر: البيانات", "اكتبي اسمك ورقمك والعنوان وهنكلمك"),
    line("سطر: الدفع", "الدفع عند الاستلام"),
    line("سطر: الشحن", "التوصيل لكل المحافظات"),
    line("سطر: المحافظة الأول", "اختاري المحافظة الأول عشان الشحن يتحسب"),
    line("سطر: التأكيد", "بنكلمك نأكد الطلب قبل ما يخرج للشحن"),
  ]),
  faq: build("faq", [
    title("عنوان: أسئلة بتتسأل كتير", "أسئلة بتتسأل كتير"),
    faq("سؤال: الدفع إزاي؟", "الدفع إزاي؟", "بتدفعي للمندوب لما يوصلك، بعد ما تتفرجي على الطلب."),
    faq("سؤال: التوصيل؟", "الشحن بيوصل إمتى؟", "بنكلمك على الواتس ونحدد معاك يوم التوصيل اللي يناسبك."),
    faq("سؤال: الاستبدال؟", "أقدر أستبدل لو المقاس مش مظبوط؟", `أيوه، الاستبدال متاح خلال ${FILL_IN} يوم من الاستلام.`),
    faq("سؤال: المحافظات؟", "بتشحنوا لكل المحافظات؟", "أيوه، بنشحن لكل محافظات مصر."),
    faq("سؤال: المعاينة؟", "أقدر أشوف الطلب قبل ما أدفع؟", "أيوه، بتفتحي الطلب قدام المندوب وتتفرجي عليه قبل الدفع."),
    faq("سؤال: اللي في العلبة؟", "إيه اللي بيوصلني في العلبة؟", "المنتج نفسه وكل حاجة مكتوبة في قسم إيه اللي في العلبة."),
    faq("سؤال: الأصلي؟", "المنتج أصلي؟", "بنبيع المنتج زي ما هو موصوف في الصفحة، ولو مش زي الوصف ترجعيه."),
    faq("سؤال: وقت التوصيل؟", "لو مش موجود في البيت وقت التوصيل؟", "المندوب بيكلمك قبل ما يجي، وتقدري تأجلي لوقت يناسبك."),
    faq("سؤال: أكتر من قطعة؟", "أقدر أطلب أكتر من قطعة؟", "أيوه، اختاري الكمية من الفورم وسعرها بيظهر على طول."),
    faq("سؤال: تأكيد الطلب؟", "الطلب بيتأكد إزاي؟", "بنكلمك على الرقم اللي كتبتيه ونأكد الطلب قبل الشحن."),
    faq("سؤال: العنوان؟", "عنواني مش واضح، أعمل إيه؟", "اكتبي أقرب علامة مميزة في خانة العنوان، والمندوب هيكلمك."),
    faq("سؤال: الضمان؟", "في ضمان على المنتج؟", "الضمان زي ما هو مكتوب في قسم الضمان في الصفحة."),
    faq("سؤال: الإلغاء؟", "أقدر ألغي الطلب؟", "أيوه، قوليلنا على الواتس قبل ما الطلب يخرج للشحن."),
    faq("سؤال: المحافظة مش في القايمة؟", "مش لاقية محافظتي في القايمة؟", "اختاري أقرب محافظة ليكي، والمندوب هيتواصل معاكي لتأكيد العنوان."),
    faq("سؤال: الكلام مع حد؟", "عايزة أتكلم مع حد قبل ما أطلب؟", "كلمينا على الواتس ونساعدك تختاري اللي يناسبك."),
  ]),
  upsell: build("upsell", [
    title("عنوان: ممكن يعجبك كمان", "ممكن يعجبك كمان"),
    title("عنوان: بيتطلبوا مع بعض", "بيتطلبوا مع بعض"),
    line("سطر: أضيفيه", "أضيفيه لطلبك"),
    line("سطر: كملي الطلب", "كملي الطلب بيه"),
  ]),
  compare: build("compare", [
    title("عنوان: شوفي الفرق", "شوفي الفرق بين الباقات"),
    line("سطر: القطعة الواحدة", "القطعة الواحدة"),
    line("سطر: الباقة اللي بتوفري فيها", "الباقة اللي بتوفري فيها"),
    line("سطر: السعر بيتحسب", "السعر بيتحسب على عدد القطع"),
  ]),
  policy: build("policy", [
    title("عنوان: الشحن والسياسات", "الشحن والسياسات"),
    line("سياسة: الشحن", "بنشحن لكل محافظات مصر"),
    line("سياسة: الدفع", "الدفع عند الاستلام"),
    line("سياسة: الاستبدال", `الاستبدال خلال ${FILL_IN} يوم من الاستلام`),
    line("سياسة: التأكيد", "بنكلمك قبل الشحن نأكد الطلب"),
    line("سياسة: العنوان", "العنوان لازم يكون واضح عشان المندوب يوصلك"),
    line("سياسة: لو اتأخر", "لو الطلب اتأخر كلمينا على الواتس"),
  ]),
};

/** Every copy in the library, in the order the sections appear in the page's own order. */
export const ALL_SECTION_COPIES: SectionCopy[] = Object.values(SECTION_COPY_LIBRARY).flat();

/** One section's copies, or an empty list for a section that carries none. */
export function copiesForSection(section: string): SectionCopy[] {
  return SECTION_COPY_LIBRARY[section as SectionKey] ?? [];
}

/** The copy with this id, or nothing. The editor resolves a merchant's edit through it. */
export function copyById(id: string): SectionCopy | undefined {
  return ALL_SECTION_COPIES.find((entry) => entry.id === id);
}

/** The sections the library covers, in the page's own order. */
export function sectionsWithCopy(): SectionKey[] {
  return (Object.keys(SECTION_COPY_LIBRARY) as SectionKey[]).filter((key) => SECTION_COPY_LIBRARY[key].length > 0);
}

/**
 * The words the merchant owns, and where each one came from.
 *
 * `values` is what the page prints; `from` remembers which suggestion a field's words started as, so
 * the editor can tell "she has not touched this yet" from "these are her words now". Both are plain
 * records: the editor stores them beside her settings, and nothing here reads a database.
 */
export type CopyEdits = {
  values: Record<string, string>;
  from: Record<string, string>;
};

export type ApplyResult = {
  /** The edits after the click. On a refusal this is the same object that came in, unchanged. */
  edits: CopyEdits;
  applied: boolean;
  /** Why nothing changed: she has edited the field, or it already holds this suggestion. */
  reason?: "edited" | "already";
};

/**
 * Put a suggested copy into a field — but never on top of words she has made her own.
 *
 * The rule, in order: an empty field takes the suggestion; a field still holding exactly the text of
 * the suggestion it came from takes the new one (she is browsing, not writing); a field she has
 * edited keeps her words and the call refuses with `reason: "edited"`; a field that never came from a
 * suggestion is treated the same way, because it is hers.
 *
 * Pure: no side effects, no storage, no automatic call anywhere. It runs when she clicks.
 */
export function applySuggestion(edits: CopyEdits, fieldKey: string, suggestion: SectionCopy): ApplyResult {
  const key = String(fieldKey ?? "").trim();
  if (!key) return { edits, applied: false, reason: "edited" };
  const current = (edits.values[key] ?? "").trim();
  if (current === suggestion.text.trim()) return { edits, applied: false, reason: "already" };

  const origin = edits.from[key];
  const previous = origin ? copyById(origin) : undefined;
  const untouched = current === "" || (previous !== undefined && current === previous.text.trim());
  if (!untouched) return { edits, applied: false, reason: "edited" };

  return {
    edits: {
      values: { ...edits.values, [key]: suggestion.text },
      from: { ...edits.from, [key]: suggestion.id },
    },
    applied: true,
  };
}

/** The same rule for a FAQ copy's answer, so a question and its answer are applied field by field. */
export function applyAnswerSuggestion(edits: CopyEdits, fieldKey: string, suggestion: SectionCopy): ApplyResult {
  if (suggestion.answer === undefined) return { edits, applied: false, reason: "edited" };
  const key = String(fieldKey ?? "").trim();
  if (!key) return { edits, applied: false, reason: "edited" };
  const current = (edits.values[key] ?? "").trim();
  if (current === suggestion.answer.trim()) return { edits, applied: false, reason: "already" };
  const origin = edits.from[key];
  const previous = origin ? copyById(origin) : undefined;
  const untouched = current === "" || (previous !== undefined && current === (previous.answer ?? "").trim());
  if (!untouched) return { edits, applied: false, reason: "edited" };
  return {
    edits: {
      values: { ...edits.values, [key]: suggestion.answer },
      from: { ...edits.from, [key]: suggestion.id },
    },
    applied: true,
  };
}

/** Where the caret is in a field: the two ends of a selection, equal when nothing is selected. */
export type Caret = { start: number; end: number };

/**
 * Put a copy into a field at the caret, keeping every word that was already there.
 *
 * A pick is an insertion, not a replacement: the sentence she wrote stays, the suggestion lands where
 * she was typing, and a selection is replaced by the copy the way typing over it would. A space is
 * added only where the copy would otherwise run into a word, so two sentences do not fuse.
 */
export function insertCopy(value: string, copy: SectionCopy, caret?: Caret | null): { value: string; caret: Caret } {
  const base = String(value ?? "");
  const start = Math.max(0, Math.min(caret?.start ?? base.length, base.length));
  const end = Math.max(start, Math.min(caret?.end ?? start, base.length));
  const before = base.slice(0, start);
  const after = base.slice(end);
  const lead = before !== "" && !/\s$/.test(before) ? " " : "";
  const trail = after !== "" && !/^\s/.test(after) ? " " : "";
  const inserted = `${lead}${copy.text}${trail}`;
  const next = `${before}${inserted}${after}`;
  const at = start + inserted.length - trail.length;
  return { value: next, caret: { start: at, end: at } };
}

/** A text the merchant wrote, on its way into the library. */
export type SavedCopyDraft = { text: string; section: SectionKey; kind?: CopyKind };

export type SaveCopyResult =
  | { ok: true; list: SectionCopy[]; copy: SectionCopy }
  | { ok: false; reason: "empty" | "duplicate" | "too_long" };

/**
 * Her own sentence, saved as a copy she can pick again later.
 *
 * The words go in **as she typed them**: no digit is turned from Arabic-Indic to Latin, nothing is
 * reworded and nothing is trimmed from the inside. Only the spaces at the two ends go, because they
 * are not part of the sentence. The copy is marked `saved` so the editor can show it as hers, and the
 * same sentence saved twice into the same section is refused instead of piling up.
 */
export function saveCopy(list: SectionCopy[], draft: SavedCopyDraft): SaveCopyResult {
  const text = String(draft.text ?? "").trim();
  if (text === "") return { ok: false, reason: "empty" };
  if (text.length > 400) return { ok: false, reason: "too_long" };
  const section = draft.section;
  const taken = new Set(list.filter((entry) => entry.section === section).map((entry) => entry.text));
  if (taken.has(text)) return { ok: false, reason: "duplicate" };
  let index = 1;
  while (list.some((entry) => entry.id === `${section}.saved.${index}`)) index += 1;
  const copy: SectionCopy = {
    id: `${section}.saved.${index}`,
    section,
    kind: draft.kind ?? "line",
    label: text.length > 28 ? `${text.slice(0, 28)}…` : text,
    text,
    origin: "saved",
    editable: true,
    fillIn: text.includes(FILL_IN),
  };
  return { ok: true, list: [...list, copy], copy };
}

/** Her saved copies first, then the suggestions: the words she chose to keep lead the list. */
export function mergeCopies(base: SectionCopy[], saved: SectionCopy[]): SectionCopy[] {
  return [...saved, ...base];
}

/** The section a saved copy belongs to, for a list that spans more than one section. */
export function copiesOf(list: SectionCopy[], section: string): SectionCopy[] {
  return list.filter((entry) => entry.section === section);
}
