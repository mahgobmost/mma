// صف العروض بيظهر من كارتين وطالع.
//
// كارت واحد لوحده في صف أربعة بيبان كأن الصف مكسور: عنوان قسم فوق كارت يتيم، والباقي فاضي. المرجع
// صفه أربعة كروت. فالقرار: اتنين فأكتر → الصف يظهر، أقل من اتنين → مايتولدش خالص.
//
// والقاعدة اللي مش بتتغير: الكارت نفسه مايتولدش غير لخصم حقيقي مسجّل في داتا التاجر (`price` أعلى من
// السعر المعروض). مفيش نسبة ولا نص من عندنا — الشرط ده بيقلّل الكروت، مش بيخترع حاجة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MIN_OFFER_CARDS, enoughOffers, offerOf } from "@/components/store/offer-cards";

const cards = readFileSync(join(process.cwd(), "components/store/offer-cards.tsx"), "utf8");

describe("صف العروض", () => {
  it("كارتين فأكتر: يظهر", () => {
    expect(enoughOffers([{}, {}])).toBe(true);
    expect(enoughOffers([{}, {}, {}, {}])).toBe(true);
  });

  it("كارت واحد أو صفر: مايتولدش", () => {
    expect(enoughOffers([])).toBe(false);
    expect(enoughOffers([{}])).toBe(false);
    expect(MIN_OFFER_CARDS).toBe(2);
  });

  it("المكوّن بيستخدم الشرط ده قبل ما يرسم", () => {
    expect(cards).toContain("if (!enoughOffers(cards)) return null;");
    // ومفيش رجوع للشرط القديم (كارت واحد يكفي).
    expect(cards).not.toContain("if (!cards.length) return null;");
  });

  it("الكارت لسه بيتولد من خصم حقيقي بس", () => {
    // منتج بسعره الكامل مش داخل الصف، ولو دخل يبقى الصف بيقول للعميل إن سعره عرض.
    expect(offerOf({ id: "a", name: "x", price: 500, currency: "EGP", image_url: null })).toBeNull();
    expect(offerOf({ id: "b", name: "y", price: 600, sale_price: 199, currency: "EGP", image_url: null })).toEqual({ now: 199, was: 600, percent: 67 });
  });
});
