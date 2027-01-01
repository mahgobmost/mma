// الحارس: مهلة القاعدة مش «النت قطع».
//
// العطل المقيس: `rpc/orders_page` بيرجع `57014 canceling statement due to statement timeout` بعد ٨ ثواني،
// والشاشة بتقول «النت قطع والطلب مامشى» — فتاجر بيدور في الراوتر والسبب إن الاستعلام نفسه طويل.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { humanError } from "./error-text";

describe("المهلة ليها جملتها", () => {
  it("57014 بتقول وقت مش شبكة", () => {
    const text = humanError({ message: "canceling statement due to statement timeout", code: "57014" });
    expect(text).toContain("وقت");
    expect(text).not.toContain("النت قطع");
  });

  it("57014 بتغلب قاعدة الشبكة حتى لو النص فيه timeout", () => {
    expect(humanError({ message: "statement timeout" })).toContain("وقت");
    expect(humanError({ message: "TypeError: Failed to fetch" })).toContain("النت قطع");
  });

  it("تقرير الأرباح بيبعت نص القاعدة في الرد عشان يتقاس", () => {
    const route = readFileSync("app/api/reports/profit/route.ts", "utf8");
    expect(route).toContain("detail: read.error.message");
    expect(route).toContain("dbCode:");
  });
});
