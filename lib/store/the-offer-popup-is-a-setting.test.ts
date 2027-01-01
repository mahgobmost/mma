// الحارس: بوب-أب الخصم بند في اللوحة، ومايظهرش من غير كود، ومايحجبش أول رسم.
//
// الطلب: «أكواد الخصم اللي بتظهر على الشاشة أول لما أدخل» — بوب-أب أول ما المتجر يفتح، بأسلوب المتجر.
// الحارس بيفشل لو: الحقول اتشالت من المخطط · بوب-أب بقى يظهر من غير كود · بقى يظهر قبل `load` ·
// مابقاش مرة واحدة في الجلسة · مابقاش يقفل بـEsc والكليك بره · الحركة مابقيتش بتقف مع
// prefers-reduced-motion · أو الكود مابقاش بلون أكسنت الثيم.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { POPUP_DEFAULTS, popupHasOffer, popupValueLabel, storePopup } from "@/lib/store/offer-popup";
import schema from "@/lib/theme/theme-schema.json";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const card = read("components/store/offer-popup.tsx");

describe("بوب-أب الخصم", () => {
  const fields = (schema.layers.schema as Array<{ _key?: string; group?: string }>).filter((field) => field._key?.startsWith("popup."));

  it("الحقول في المخطط، مجموعة واحدة", () => {
    expect(fields.length).toBeGreaterThanOrEqual(7);
    expect(new Set(fields.map((field) => field.group))).toEqual(new Set(["بوب-أب الخصم"]));
  });

  it("مفيش كود = مفيش بوب-أب", () => {
    expect(popupHasOffer(storePopup({ "popup.code": "   " }))).toBe(false);
    expect(popupHasOffer(POPUP_DEFAULTS)).toBe(false);
    expect(popupHasOffer(storePopup({ "popup.code": "WELCOME10" }))).toBe(true);
    // والصفحة بتسأل قبل ما ترندره.
    expect(read("app/s/[slug]/page.tsx")).toContain("popupHasOffer(offerPopup)");
  });

  it("القيمة بتتكتب بوحدة نوعها", () => {
    expect(popupValueLabel(storePopup({ "popup.value": "10", "popup.kind": "percent" }))).toBe("10% خصم");
    expect(popupValueLabel(storePopup({ "popup.value": "50", "popup.kind": "amount" }), "ج.م")).toBe("50 ج.م خصم");
    expect(popupValueLabel(POPUP_DEFAULTS)).toBeNull();
  });

  it("المهلة من 0 لـ60، وأي حاجة برّه ترجع لصفر", () => {
    expect(storePopup({ "popup.delay": "0" }).delaySeconds).toBe(0);
    expect(storePopup({ "popup.delay": "5" }).delaySeconds).toBe(5);
    expect(storePopup({ "popup.delay": "600" }).delaySeconds).toBe(0);
  });

  it("مايظهرش قبل أول رسم: بعد load، وبعد الإنترو كمان", () => {
    expect(card).toContain('document.readyState === "complete"');
    // التسلسل اتغيّر بقرار صاحب النظام: «شاشتين منفصلتين» — البوب-أب مايطلعش مع الإنترو ولا قبله.
    expect(card).toContain('window.addEventListener("load", onReady');
    expect(card).toContain("if (!ready || !introDone) return;");
    expect(card).toContain("whenIntroDone(");
    expect(card).toContain("POPUP_GAP_MS");
  });

  it("مرة واحدة في الجلسة، ويقفل بـEsc وبره", () => {
    expect(card).toContain("mma-offer-");
    expect(card).toContain('event.key === "Escape"');
    expect(card).toContain("cardRef.current.contains(event.target as Node)");
  });

  it("الكود بلون الأكسنت، وزرار النسخ بيتحوّل", () => {
    expect(card).toContain("color: theme.accent");
    // نص الزرار بقى من اللوحة («نص الزرار»)، والنسخ بيفضل وظيفته: بيتحوّل «اتنسخ ✓» بعد النسخ.
    expect(card).toContain('copied ? "اتنسخ ✓" : popupButtonLabel(popup)');
    expect(card).toContain("minHeight: 44");
  });

  it("الحركة بتقف مع prefers-reduced-motion", () => {
    expect(card).toContain("@media (prefers-reduced-motion: reduce)");
    expect(card).toContain("animation:none!important");
  });
});
