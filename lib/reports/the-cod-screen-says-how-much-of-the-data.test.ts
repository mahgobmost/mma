// `/cod` بقت تقول «كام من كام»، مش «أول ١٠٠٠».
//
// اتقاس: الشاشة كانت بتكتب «آخر ٩٠ يوم · أول ١٠٠٠ أوردر» والداتابيز فيها ٥٠,٤٠١ — صادق، بس سهل يتفوّت:
// التاجر بيقرا رقمًا على إنه المتجر كله. نفس `coverageLine` اللي في `/reports/sales` و`/bi`، ومقامها من
// `count: "exact"` مش من عدد الصفوف.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { coverageLine } from "@/lib/reports/coverage";

const page = readFileSync(join(process.cwd(), "app/cod/page.tsx"), "utf8");

describe("تغطية /cod", () => {
  it("السطر من التعريف المشترك", () => {
    expect(page).toContain("coverageLine(orders.length, dbOrders");
  });

  it("والمقام من عدّ حقيقي", () => {
    expect(page).toContain('count: "exact"');
    expect(page).not.toContain("آخر 90 يوم · أول ${ORDERS_MAX} أوردر");
  });

  it("والنص بيقول الرقمين لما القراية ناقصة", () => {
    const text = coverageLine(1000, 50401, "أوردر").text;
    // الرقم بيتنسّق بـen-US في التعريف المشترك: «50,401».
    expect(text).toContain("50,401");
  });
});
