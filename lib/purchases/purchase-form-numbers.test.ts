// أمر الشراء: السطر الغلط بيوقف الحفظ، مش بيتبعت ومش بيتشال في السكوت.
//
// كان فيه فلتر `Number(line.quantity) > 0` بيشيل السطر الغلط من غير ما يقول حاجة — التاجر كتب سطر،
// الأمر اتكتب من غيره، والشاشة قالت «اتسجل». والسعر السالب كان بيعدّي الفلتر ده ويتبعت لعمود القاعدة
// بيرفضه، فيرجع خطأ سيرفر على فورم كان يقدر يقول أي خانة غلط.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { poTotal } from "../../app/purchases/total";

const page = readFileSync(join(process.cwd(), "app/purchases/page.tsx"), "utf8");
const submit = page.slice(page.indexOf("async function submit()"));

describe("أرقام أمر الشراء", () => {
  it("سعر أو كمية بالسالب مش بيتحسبوا فلوس", () => {
    expect(poTotal([{ quantity: 3, unit_cost: -100 }]).invalid).toBe(1);
    expect(poTotal([{ quantity: -3, unit_cost: 100 }]).invalid).toBe(1);
    expect(poTotal([{ quantity: 3, unit_cost: 100 }]).invalid).toBe(0);
  });

  it("الحفظ بيرفض السطر الغلط قبل أي طلب", () => {
    const guard = submit.indexOf("const wrong = filled.find");
    const send = submit.indexOf('.from("purchase_orders")');
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(send);
    expect(submit.slice(guard, send)).toContain("return;");
    // The message names the box, and the line is not silently dropped any more.
    expect(submit).toContain("كمية فاضية أو صفر");
    expect(submit).toContain("سعر سالب أو مش رقم");
    expect(submit).not.toContain("Number(line.quantity) > 0);");
  });

  it("دبل كليك واحد: جارد قبل أول await والزرار بيتقفل", () => {
    expect(submit).toContain("if (saving) return;");
    expect(page).toContain("loading={saving} disabled={saving}");
  });

  it("المسح موجود في القايمة، والاستلام محمي", () => {
    expect(page).toContain("async function remove(po: Po)");
    expect(page).toContain("اتستلم والمخزون اتحرك بسببه");
  });
});
