// بوب-أب الخصم: بيظهر أول ما المتجر يفتح، بأسلوب المتجر نفسه.
//
// الشروط اللي الحل مبني عليها (وكلها مقاسة أو مطلوبة صريح):
// - **مفيش كود = مفيش بوب-أب**: بند في اللوحة بلا كود مش بيفتح حاجة على العميل.
// - **مايحجبش أول رسم**: بيظهر بعد `load` (أو idle)، مش قبل الصورة الأولى.
// - **مرة واحدة في الجلسة** لكل متجر، ويقفل بـEsc وبالكليك بره.
// - **ألوان وخطوط الثيم**: الكارت ورقي، والكود بلون الأكسنت، والعنوان بخط عنوان الثيم.
// - `prefers-reduced-motion` بيوقف حركة الدخول والخروج.
export type PopupKind = "percent" | "amount";

export type OfferPopup = {
  /** الكود اللي العميل ينسخه. فاضي = مفيش بوب-أب. */
  code: string;
  kind: PopupKind;
  value: number | null;
  title: string | null;
  line: string | null;
  image: string | null;
  /** كام ثانية بعد فتح الصفحة. صفر = أول ما تدخل. */
  delaySeconds: number;
};

export const POPUP_DEFAULTS: OfferPopup = { code: "", kind: "percent", value: null, title: null, line: null, image: null, delaySeconds: 0 };

export const POPUP_KEYS = [
  "popup.code",
  "popup.kind",
  "popup.value",
  "popup.title",
  "popup.line",
  "popup.image",
  "popup.delay",
] as const;

const clean = (value: unknown, max = 120): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

export function storePopup(overrides?: Record<string, string | number> | null): OfferPopup {
  if (!overrides) return { ...POPUP_DEFAULTS };
  const code = clean(overrides["popup.code"], 40) ?? "";
  const kind: PopupKind = String(overrides["popup.kind"] ?? "") === "amount" ? "amount" : "percent";
  const rawValue = Number(overrides["popup.value"]);
  const value = Number.isFinite(rawValue) && rawValue > 0 ? rawValue : null;
  const rawDelay = Number(overrides["popup.delay"]);
  // ٠–٦٠ ثانية. أكتر من كده العميل مش واقف، والبوب-أب بيبقى إزعاج مش عرض.
  const delaySeconds = Number.isFinite(rawDelay) && rawDelay >= 0 && rawDelay <= 60 ? Math.round(rawDelay) : 0;
  return {
    code,
    kind,
    value,
    title: clean(overrides["popup.title"]),
    line: clean(overrides["popup.line"]),
    image: clean(overrides["popup.image"], 400),
    delaySeconds,
  };
}

/** هل البوب-أب ليه حاجة يقولها؟ بلا كود مفيش عرض. */
export function popupHasOffer(popup: OfferPopup): boolean {
  return popup.code.trim() !== "";
}

/** «١٠٪ خصم» أو «٥٠ ج.م خصم» — الوحدة من نوع الخصم، مش نص مخزّن. */
export function popupValueLabel(popup: OfferPopup, currency = "ج.م"): string | null {
  if (popup.value === null) return null;
  return popup.kind === "percent" ? `${popup.value}% خصم` : `${popup.value} ${currency} خصم`;
}
