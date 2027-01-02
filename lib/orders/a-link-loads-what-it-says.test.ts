// اللينك المفلتر لازم يتقرا **قبل** أول قراية للقايمة. الشاشة كانت بتقرا القايمة بلا فلتر الأول، وبعدين
// تقرا الـURL وتقراها تاني — ولما الرد القديم يوصل الأخير، الجدول بيعرض كل الأوردرات تحت تاب معلّم
// «تحت المراجعة». مقاس على `/orders?tab=status%3Anew` و`/orders?q=zzzz`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const page = readFileSync(join(root, "app/orders/page.tsx"), "utf8");

describe("اللينك المفلتر بيحمّل اللي هو بيقوله", () => {
  it("أول قراية للقايمة بتستنى لحد ما الـURL يتقري", () => {
    expect(/useEffect\(\(\) => \{\s*\n\s*if \(!urlRead\) return;\s*\n\s*void load\(\);/.test(page)).toBe(true);
  });

  it("القراية الأقدم مابتكتبش فوق الأحدث", () => {
    expect(page.includes("loadSeq")).toBe(true);
    expect(/if \(mine !== loadSeq\.current\) return;/.test(page)).toBe(true);
  });

  it("الـURL بيتقري فعلًا عند الفتح — التاب والبحث والفلاتر والكورسور", () => {
    // الصفحة بقت كورسور: اللينك بيحمل `after` مش `page`، ومفيش أي حاجة بتكتب `page=` تاني.
    for (const param of ['p.get("q")', 'p.get("tab")', 'p.get("status")', 'p.get("payment")', 'p.get("from")', 'p.get("to")', 'p.get("after")']) {
      expect({ param, read: page.includes(param) }).toEqual({ param, read: true });
    }
  });
});
