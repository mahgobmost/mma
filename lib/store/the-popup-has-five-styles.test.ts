// بوب-أب الخصم: خمسة ستايلات وتحكم كامل — طلب صاحب النظام حرفيًا: «يكون بكذا استايل وتحكم كامل».
//
// الحارس بيفشل لو: ستايل اتشال · حقل في المخطط مابقاش بيتقرا · التحكم مابقاش بيقصّ (مهلة/مدة/تكرار/
// إغلاق تلقائي) · المفتاح مابقاش بيوقف العرض · الصفحات مابقيتش بتتحكم · أو المعاينة في اللوحة مابقيتش
// بتقرا من نفس التعريف اللي المتجر بيقرا منه (فتبقى معاينة بتكدب).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  POPUP_KEYS,
  POPUP_MOTIONS,
  POPUP_PAGES,
  POPUP_STYLES,
  popupButtonColor,
  popupButtonLabel,
  popupDue,
  popupPlace,
  storePopup,
  type OfferPopup,
} from "./offer-popup";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const schema = JSON.parse(read("lib/theme/theme-schema.json")).layers.schema as Array<{ _key: string; group?: string; default?: unknown }>;

const base = (patch: Partial<OfferPopup> = {}): OfferPopup => ({ ...storePopup(null), code: "SAVE10", ...patch });

describe("خمسة ستايلات", () => {
  it("خمسة، وكل واحد ليه مكان محدد", () => {
    expect(POPUP_STYLES.map((entry) => entry.key)).toEqual(["card", "bar", "drawer", "fullscreen", "corner"]);
    expect(popupPlace(base({ style: "bar" }))).toBe("bottom");
    expect(popupPlace(base({ style: "fullscreen" }))).toBe("center");
    expect(popupPlace(base({ style: "drawer" }))).toBe("right");
    expect(popupPlace(base({ style: "drawer", place: "left" }))).toBe("left");
    expect(popupPlace(base({ style: "corner" }))).toBe("corner");
    expect(popupPlace(base({ style: "card", place: "top" }))).toBe("top");
  });

  it("الستايل اللي مش معروف بيرجع لكارت، مش لشكل فاضي", () => {
    expect(storePopup({ "popup.style": "نص غريب" }).style).toBe("card");
    expect(storePopup({ "popup.motion": "نص غريب" }).motion).toBe("fade");
    expect(storePopup({ "popup.pages": "نص غريب" }).pages).toBe("all");
  });
});

describe("التحكم بيقصّ في مكان واحد", () => {
  it("المهلة ٠–٦٠ · الحركة ١٢٠–٨٠٠ · التكرار ٠–١٦٨ ساعة · الإغلاق التلقائي ٠–٦٠", () => {
    expect(storePopup({ "popup.delay": "600" }).delaySeconds).toBe(0);
    expect(storePopup({ "popup.delay": "8" }).delaySeconds).toBe(8);
    expect(storePopup({ "popup.motionMs": "50" }).motionMs).toBe(240);
    expect(storePopup({ "popup.motionMs": "900" }).motionMs).toBe(240);
    expect(storePopup({ "popup.repeatHours": "500" }).repeatHours).toBe(0);
    expect(storePopup({ "popup.repeatHours": "6" }).repeatHours).toBe(6);
    expect(storePopup({ "popup.autoClose": "90" }).autoCloseSeconds).toBe(0);
    expect(storePopup({ "popup.autoClose": "10" }).autoCloseSeconds).toBe(10);
  });

  it("نص الزرار ولونه: الافتراضي من الثيم، واللي كتبه التاجر بيغلب", () => {
    expect(popupButtonLabel(base())).toBe("استخدم الكود");
    expect(popupButtonLabel(base({ buttonText: "خد الخصم" }))).toBe("خد الخصم");
    expect(popupButtonColor(base(), "#00674d")).toBe("#00674d");
    expect(popupButtonColor(base({ buttonColor: "#C2185B" }), "#00674d")).toBe("#C2185B");
    // لون مش صالح = أكسنت الثيم، مش لون مخترع ولا كود لون مكسور.
    expect(storePopup({ "popup.buttonColor": "red" }).buttonColor).toBeNull();
  });

  it("المفتاح بيوقف العرض، والغياب معناه شغّال (متجر قديم مايفقدش عرضه)", () => {
    expect(storePopup({ "popup.enabled": "0" }).enabled).toBe(false);
    expect(storePopup({}).enabled).toBe(true);
    expect(popupDue({ popup: base({ enabled: false }), page: "home", seenThisSession: false, lastSeenAt: null, now: 0 })).toBe(false);
  });

  it("بلا كود مفيش عرض، والحركات والتكرار والصفحات بيحكموا", () => {
    expect(popupDue({ popup: base({ code: "  " }), page: "home", seenThisSession: false, lastSeenAt: null, now: 0 })).toBe(false);
    expect(popupDue({ popup: base(), page: "home", seenThisSession: true, lastSeenAt: null, now: 0 })).toBe(false);
    expect(popupDue({ popup: base({ pages: "cart" }), page: "home", seenThisSession: false, lastSeenAt: null, now: 0 })).toBe(false);
    expect(popupDue({ popup: base({ pages: "cart" }), page: "cart", seenThisSession: false, lastSeenAt: null, now: 0 })).toBe(true);
    // كل ٦ ساعات: شافه قبل ساعة = مش دلوقتي، وقبل ٧ = أيوه.
    const hourly = base({ repeatHours: 6 });
    const hour = 3_600_000;
    expect(popupDue({ popup: hourly, page: "home", seenThisSession: true, lastSeenAt: 0, now: 1 * hour })).toBe(false);
    expect(popupDue({ popup: hourly, page: "home", seenThisSession: true, lastSeenAt: 0, now: 7 * hour })).toBe(true);
    expect(POPUP_MOTIONS.map((entry) => entry.key)).toEqual(["fade", "slide", "scale"]);
    expect(POPUP_PAGES.map((entry) => entry.key)).toEqual(["all", "home", "product", "cart"]);
  });
});

describe("اللوحة والمخطط ماشيين مع الكود", () => {
  it("كل حقل في المخطط بيتقرا، وكل مفتاح في الكود موجود في المخطط", () => {
    const inSchema = schema.filter((field) => field._key.startsWith("popup.")).map((field) => field._key);
    expect([...inSchema].sort()).toEqual([...POPUP_KEYS].sort());
    for (const key of inSchema) expect(storePopup({ [key]: "1" }), key).toBeTruthy();
    expect(schema.filter((field) => field._key.startsWith("popup.")).every((field) => field.group === "بوب-أب الخصم")).toBe(true);
  });

  it("المعاينة في اللوحة بتقرا من نفس التعريف، والمكوّن بيرسم بالستايل المختار", () => {
    const preview = read("components/store/offer-popup-preview.tsx");
    // المعاينة بترسم بنفس الإطار والنص واللون اللي المتجر بيرسم بيهم — مش نسخة تانية.
    expect(preview).toContain("popupFrame(");
    expect(preview).toContain("popupButtonColor(");
    expect(preview).toContain("popupButtonLabel(");
    expect(preview).toContain("popupHasOffer(");
    const card = read("components/store/offer-popup.tsx");
    expect(card).toContain("popupFrame(");
    expect(card).toContain("data-offer-style={popup.style}");
    const editor = read("app/themes/theme-editor.tsx");
    expect(editor).toContain("OfferPopupPreview");
    expect(editor).toContain("storePopup(");
  });
});
