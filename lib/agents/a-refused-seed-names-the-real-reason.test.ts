// الحارس: رسالة فشل تجهيز الوكلاء بتقول السبب الحقيقي، مش «جرّب من حساب صاحب المساحة».
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const route = readFileSync("app/api/runs/route.ts", "utf8");
const chain = readFileSync("lib/agents/chain.ts", "utf8");

describe("فشل تجهيز الوكلاء", () => {
  it("مفيش نصيحة مستحيلة للمالك", () => {
    // الجملة ممكن تيجي في تعليق يشرح العيب القديم — الممنوع إنها تكون في رسالة للمستخدم.
    const messageLines = route.split("\n").filter((line) => !line.trim().startsWith("//") && !line.trim().startsWith("*"));
    expect(messageLines.join("\n")).not.toContain("جرّب من حساب صاحب المساحة");
  });
  it("الرد بيحمل السبب الحقيقي", () => {
    expect(route).toContain("chain.detail");
    expect(route).toContain("القاعدة قالت");
  });
  it("السبب بيتسجل في اللوج كمان", () => {
    expect(route).toContain('console.error("[runs] تجهيز الوكلاء فشل"');
  });
  it("كل مسار كتابة بيرجّع تفصيل", () => {
    const writes = chain.split('return empty("write"').length - 1;
    const withDetail = chain.split('return empty("write",').length - 1;
    expect(writes).toBeGreaterThan(0);
    expect(withDetail).toBe(writes);
  });
});
