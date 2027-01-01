// بوب-أب الخصم: بيظهر أول ما المتجر يفتح، بأسلوب المتجر نفسه.
//
// الشروط اللي الحل مبني عليها (وكلها مقاسة أو مطلوبة صريح):
// - **مفيش كود = مفيش بوب-أب**: بند في اللوحة بلا كود مش بيفتح حاجة على العميل.
// - **مايحجبش أول رسم**: بيظهر بعد `load` (أو idle)، مش قبل الصورة الأولى — وكمان بعد الإنترو.
// - **خمسة ستايلات** يختار منها التاجر، وكل واحد بياخد ألوان وخطوط الثيم من غير ما يكتب لون.
// - **مرة واحدة في الجلسة** (أو كل X ساعة لو التاجر طلب)، ويقفل بـEsc وبالكليك بره.
// - `prefers-reduced-motion` بيوقف حركة الدخول والخروج.
//
// الطلب اللي وسّع الملف: «عايز تطوير لموضوع البوب اب يكون بكذا استايل وتحكم كامل». التحكم كله هنا
// **بيتقري ويقصّ في مكان واحد** — المكوّن بيرسم، والملف ده بيقول إيه اللي يتعرض وإمتى.
export type PopupKind = "percent" | "amount";
export type PopupStyle = "card" | "bar" | "drawer" | "fullscreen" | "corner";
export type PopupMotion = "fade" | "slide" | "scale";
export type PopupPlace = "center" | "top" | "bottom" | "left" | "right" | "corner";
export type PopupPage = "all" | "home" | "product" | "cart";

export type OfferPopup = {
  /** الكود اللي العميل ينسخه. فاضي = مفيش بوب-أب. */
  code: string;
  kind: PopupKind;
  value: number | null;
  title: string | null;
  line: string | null;
  image: string | null;
  /** شكل العرض: كارت في النص · شريط سفلي · درج جانبي · ملء الشاشة بصورة · كارت صغير في الركن. */
  style: PopupStyle;
  /** الموضع — للكارت والركن بس؛ الباقي شكله بيحدد مكانه. */
  place: PopupPlace;
  /** حركة الدخول. */
  motion: PopupMotion;
  /** مدة الحركة بالمللي. */
  motionMs: number;
  /** كام ثانية بعد فتح الصفحة. صفر = أول ما تدخل. */
  delaySeconds: number;
  /** نص الزرار. فاضي = «استخدم الكود». */
  buttonText: string | null;
  /** لون الزرار (hex). فاضي = أكسنت الثيم. */
  buttonColor: string | null;
  /** كل كام ساعة يتعرض تاني. صفر = مرة واحدة في الجلسة. */
  repeatHours: number;
  /** فين يظهر: كل الصفحات · الرئيسية · صفحة المنتج · السلة. */
  pages: PopupPage;
  /** يقفل لوحده بعد كام ثانية. صفر = مايقفلش لوحده. */
  autoCloseSeconds: number;
  /** مفتاح التاجر. */
  enabled: boolean;
};

export const POPUP_DEFAULTS: OfferPopup = {
  code: "",
  kind: "percent",
  value: null,
  title: null,
  line: null,
  image: null,
  style: "card",
  place: "center",
  motion: "fade",
  motionMs: 240,
  delaySeconds: 0,
  buttonText: null,
  buttonColor: null,
  repeatHours: 0,
  pages: "all",
  autoCloseSeconds: 0,
  enabled: true,
};

export const POPUP_KEYS = [
  "popup.code",
  "popup.kind",
  "popup.value",
  "popup.title",
  "popup.line",
  "popup.image",
  "popup.style",
  "popup.place",
  "popup.motion",
  "popup.motionMs",
  "popup.delay",
  "popup.buttonText",
  "popup.buttonColor",
  "popup.repeatHours",
  "popup.pages",
  "popup.autoClose",
  "popup.enabled",
] as const;

/** الستايلات الخمسة، بأسمائها اللي بتوصل للتاجر. */
export const POPUP_STYLES: Array<{ key: PopupStyle; label: string; hint: string }> = [
  { key: "card", label: "كارت في النص", hint: "الأنسب لعرض واحد واضح: الكود في النص والشاشة حواليه." },
  { key: "bar", label: "شريط سفلي", hint: "خفيف ومايغطّيش المنتجات: سطر واحد وكود وزرار." },
  { key: "drawer", label: "درج جانبي", hint: "بيطلع من الجنب زي سلة الدرج، ومناسب للعروض اللي فيها تفاصيل." },
  { key: "fullscreen", label: "ملء الشاشة بصورة", hint: "للعروض الكبيرة: صورة تغطي الشاشة والكود فوقها." },
  { key: "corner", label: "كارت صغير في الركن", hint: "أهدأ شكل: كارت صغير في الركن مايمنعش التصفح." },
];

export const POPUP_MOTIONS: Array<{ key: PopupMotion; label: string }> = [
  { key: "fade", label: "ظهور هادي" },
  { key: "slide", label: "دخول من الجنب" },
  { key: "scale", label: "تكبير من النص" },
];

export const POPUP_PAGES: Array<{ key: PopupPage; label: string }> = [
  { key: "all", label: "كل الصفحات" },
  { key: "home", label: "الرئيسية" },
  { key: "product", label: "صفحة المنتج" },
  { key: "cart", label: "السلة" },
];

const clean = (value: unknown, max = 120): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => {
  const text = String(value ?? "").trim();
  return (allowed as readonly string[]).includes(text) ? (text as T) : fallback;
};

const numberIn = (value: unknown, min: number, max: number, fallback: number): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return Math.round(parsed);
};

const hex = (value: unknown): string | null => {
  const text = String(value ?? "").trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(text) ? text : null;
};

export function storePopup(overrides?: Record<string, string | number | boolean> | null): OfferPopup {
  if (!overrides) return { ...POPUP_DEFAULTS };
  const rawValue = Number(overrides["popup.value"]);
  const value = Number.isFinite(rawValue) && rawValue > 0 ? rawValue : null;
  return {
    code: clean(overrides["popup.code"], 40) ?? "",
    kind: pick(overrides["popup.kind"], ["percent", "amount"] as const, "percent"),
    value,
    title: clean(overrides["popup.title"]),
    line: clean(overrides["popup.line"]),
    image: clean(overrides["popup.image"], 400),
    style: pick(overrides["popup.style"], POPUP_STYLES.map((entry) => entry.key), "card"),
    place: pick(overrides["popup.place"], ["center", "top", "bottom", "left", "right", "corner"] as const, "center"),
    motion: pick(overrides["popup.motion"], POPUP_MOTIONS.map((entry) => entry.key), "fade"),
    // ١٢٠–٨٠٠ مللي: أقل من كده الحركة مش بتتشاف، وأكتر من كده الشاشة بتقف مستنية.
    motionMs: numberIn(overrides["popup.motionMs"], 120, 800, POPUP_DEFAULTS.motionMs),
    // ٠–٦٠ ثانية. أكتر من كده العميل مش واقف، والبوب-أب بيبقى إزعاج مش عرض.
    delaySeconds: numberIn(overrides["popup.delay"], 0, 60, 0),
    buttonText: clean(overrides["popup.buttonText"], 40),
    buttonColor: hex(overrides["popup.buttonColor"]),
    // كل كام ساعة: ٠ = مرة في الجلسة، وحتى أسبوع.
    repeatHours: numberIn(overrides["popup.repeatHours"], 0, 168, 0),
    pages: pick(overrides["popup.pages"], POPUP_PAGES.map((entry) => entry.key), "all"),
    autoCloseSeconds: numberIn(overrides["popup.autoClose"], 0, 60, 0),
    // المفتاح: الغياب = شغّال (متجر قديم مايعرفش الحقل مايفقدش عرضه)، والإيقاف صريح.
    enabled: String(overrides["popup.enabled"] ?? "1") !== "0",
  };
}

/** هل البوب-أب ليه حاجة يقولها؟ بلا كود مفيش عرض — وبلا مفتاح مفيش عرض. */
export function popupHasOffer(popup: OfferPopup): boolean {
  return popup.enabled && popup.code.trim() !== "";
}

/** «١٠٪ خصم» أو «٥٠ ج.م خصم» — الوحدة من نوع الخصم، مش نص مخزّن. */
export function popupValueLabel(popup: OfferPopup, currency = "ج.م"): string | null {
  if (popup.value === null) return null;
  return popup.kind === "percent" ? `${popup.value}% خصم` : `${popup.value} ${currency} خصم`;
}

/** نص الزرار: اللي التاجر كتبه، وإلا الافتراضي. */
export function popupButtonLabel(popup: OfferPopup): string {
  return popup.buttonText?.trim() || "استخدم الكود";
}

/** لون الزرار: اللي التاجر اختاره، وإلا أكسنت الثيم — مش لون مخترع. */
export function popupButtonColor(popup: OfferPopup, accent: string): string {
  return popup.buttonColor ?? accent;
}

/** الصفحة دي بتستقبل العرض؟ */
export function popupFitsPage(popup: OfferPopup, page: Exclude<PopupPage, "all">): boolean {
  return popup.pages === "all" || popup.pages === page;
}

/**
 * يتعرض ولا لأ — قراية واحدة لكل الشروط، عشان المكوّن مايبقاش فيه قرار تاني.
 *
 * `lastSeenAt` وقت آخر عرض محفوظ على الجهاز. صفر تكرار = مرة في الجلسة (المفتاح بيتمسح مع الجلسة)،
 * وأي رقم أكبر = الفاصل بالساعات.
 */
export function popupDue(input: {
  popup: OfferPopup;
  page: Exclude<PopupPage, "all">;
  seenThisSession: boolean;
  lastSeenAt: number | null;
  now: number;
}): boolean {
  const { popup, page, seenThisSession, lastSeenAt, now } = input;
  if (!popupHasOffer(popup)) return false;
  if (!popupFitsPage(popup, page)) return false;
  if (popup.repeatHours <= 0) return !seenThisSession;
  if (lastSeenAt === null) return true;
  return now - lastSeenAt >= popup.repeatHours * 3_600_000;
}

/** الموضع النهائي: الستايل بيحدد مكانه، والتاجر يقدر يحرّك الكارت والركن بس. */
export function popupPlace(popup: OfferPopup): PopupPlace {
  if (popup.style === "bar") return "bottom";
  if (popup.style === "drawer") return popup.place === "left" ? "left" : "right";
  if (popup.style === "fullscreen") return "center";
  if (popup.style === "corner") return "corner";
  return popup.place === "corner" ? "corner" : popup.place;
}

/**
 * إطار العرض: مكان الكارت وحجمه لكل ستايل — تعريف واحد بيستخدمه المتجر الحيّ والمعاينة في اللوحة،
 * عشان المعاينة ماتبقاش شكل تاني.
 */
export function popupFrame(place: PopupPlace, style: PopupStyle): { wrap: Record<string, unknown>; card: Record<string, unknown> } {
  const edge = { padding: style === "fullscreen" ? 0 : 16 };
  if (style === "bar") return { wrap: { ...edge, alignItems: "end", justifyItems: "stretch" }, card: { width: "100%" } };
  if (style === "fullscreen") return { wrap: { ...edge, alignItems: "stretch", justifyItems: "stretch" }, card: { width: "100%", height: "100%" } };
  if (style === "drawer") {
    const side = place === "left" ? "start" : "end";
    return { wrap: { ...edge, alignItems: "stretch", justifyItems: side }, card: { height: "100%", width: "min(88vw, 360px)" } };
  }
  switch (place) {
    case "top":
      return { wrap: { ...edge, alignItems: "start", justifyItems: "center" }, card: { width: "min(92vw, 420px)" } };
    case "bottom":
      return { wrap: { ...edge, alignItems: "end", justifyItems: "center" }, card: { width: "min(92vw, 420px)" } };
    case "left":
      return { wrap: { ...edge, alignItems: "stretch", justifyItems: "start" }, card: { height: "100%", width: "min(88vw, 360px)" } };
    case "right":
      return { wrap: { ...edge, alignItems: "stretch", justifyItems: "end" }, card: { height: "100%", width: "min(88vw, 360px)" } };
    case "corner":
      return { wrap: { ...edge, alignItems: "end", justifyItems: "end" }, card: { width: "min(86vw, 300px)" } };
    default:
      return { wrap: { ...edge, alignItems: "center", justifyItems: "center" }, card: { width: "min(92vw, 420px)" } };
  }
}
