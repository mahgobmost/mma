// إجراء في قايمة منسدلة بيقفل القايمة أول حاجة. لو الريكوست فشل والشبكة مقطوعة، الرابط بيرمي استثناء
// قبل ما يرجّع `error` — ومن غير `catch` الشاشة بتفضل زي ما هي: المستخدم داس «أرشفة» والأوردر لسه قدامه
// ومفيش كلمة. ده مقاس على /orders/#2 بشبكة مقطوعة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const detail = readFileSync(join(root, "app/orders/[id]/page.tsx"), "utf8");
const list = readFileSync(join(root, "app/orders/page.tsx"), "utf8");

/** جسم دالة من أول سطرها لحد القوس اللي بيقفلها على نفس مستوى المسافة. */
function bodyOf(source: string, signature: string): string {
  const start = source.indexOf(signature);
  expect({ signature, found: start >= 0 }).toEqual({ signature, found: true });
  const lines = source.slice(start).split("\n");
  const indent = (lines[0] ?? "").match(/^\s*/)?.[0] ?? "";
  const out = [lines[0] ?? ""];
  for (const line of lines.slice(1)) {
    if (line === `${indent}}`) break;
    out.push(line);
  }
  return out.join("\n");
}

describe("إجراء فاشل في القايمة بيقول إنه فشل", () => {
  it("أرشفة الأوردر من صفحته بتلف في try/catch", () => {
    const body = bodyOf(detail, "async function archiveOrder()");
    expect(body.includes("catch")).toBe(true);
    expect(body.includes("humanWriteError")).toBe(true);
    expect(body.includes("finally")).toBe(true);
  });

  it("أرشفة مجموعة من القايمة بتلف في try/catch", () => {
    const body = bodyOf(list, "async function archiveNow()");
    expect(body.includes("catch")).toBe(true);
  });

  it("نقل أوردر من شريط المجموعة بيلف في try/catch", () => {
    const body = bodyOf(list, "async function moveSelected(next: string)");
    expect(body.includes("catch")).toBe(true);
  });

  it("رسالة الأرشفة مش نص قاعدة بيانات إنجليزي", () => {
    expect(/archiveError\.message/.test(list)).toBe(false);
    expect(/archiveError\.message/.test(detail)).toBe(false);
  });

  // شريط الإجراءات الجماعية كان بيتخفي وهو فاضي، فزرار «طباعة الطلبات المحددة» مكانش موجود أصلًا لحد
  // ما المستخدم يعلّم على أوردر — واللي يدوّر عليه بيدوس ومفيش أي رد. دلوقتي بيبان دايمًا، والأزرار
  // مقفولة، وفيه سطر بيقول ليه.
  it("شريط الإجراءات الجماعية بيبان فاضي وبيقول إيه الناقص", () => {
    expect(list).not.toMatch(/eo-bulk[^"]*"\}\}\s*style=\{\{ display: picked\.size > 0/);
    expect(list).toContain("محددتش أوردر — علّم على الأوردر اللي عايز تشتغل عليه الأول");
    expect(list).toMatch(/disabled=\{busy \|\| picked\.size === 0\}[^>]*onClick=\{printSelected\}/);
  });

  it("سعر الوحدة في سطر الأوردر بيتقرّب بالقروش زي باقي الشاشة", () => {
    expect(/Math\.round\(unitPrice/.test(detail)).toBe(false);
    expect(/roundMoney\(unitPrice \* units\)/.test(detail)).toBe(true);
  });

  it("الاشتراك في التنبيهات بيفحص العضوية قبل ما يكتب", () => {
    const push = readFileSync(join(root, "app/api/push/subscribe/route.ts"), "utf8");
    const guardAt = push.indexOf("ownsWorkspace(guard.caller, workspaceId)");
    const writeAt = push.indexOf('.from("push_subscriptions")');
    expect(guardAt).toBeGreaterThan(0);
    expect(writeAt).toBeGreaterThan(guardAt);
  });
});
