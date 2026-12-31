// رسالة فشل بتقول الفعل اللي فشل والسبب الحقيقي. الشاشة كانت بتقول «الإعداد على القاعدة لسه ما نزلش»
// على أي فشل في قراية قايمة الأجهزة — والقاعدة سليمة والدالة شغالة — فالمستخدم (وأنا) بندوّر في المكان
// الغلط. القاعدة: ممنوع رسالة تشخيص تقنية تفترض سبب مش متأكد منه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const security = readFileSync(join(root, "app/security/page.tsx"), "utf8");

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

describe("رسالة الفشل بتسمّي الفعل والسبب", () => {
  it("قايمة الأجهزة: الرسالة بتتبني من سبب القاعدة، مش من تخمين", () => {
    const body = bodyOf(security, "const loadSessions = useCallback(async () => {");
    expect(body.includes("مقدرناش نجيب قايمة الأجهزة دلوقتي")).toBe(true);
    expect(body.includes("humanError(")).toBe(true);
    // التعليق بيشرح الرسالة القديمة، فالممنوع هو النص اللي بيتعرض: أي `setSessionsNote` بيكتبها.
    expect(/setSessionsNote\(\s*"[^"]*الإعداد على القاعدة/.test(body)).toBe(false);
  });

  it("قراية قايمة الأجهزة بتمسك قطع الشبكة كمان", () => {
    const body = bodyOf(security, "const loadSessions = useCallback(async () => {");
    expect(body.includes("catch")).toBe(true);
  });

  it("«الدالة لسه ما نزلتش» بتتقال بس لما الخطأ يقول كده", () => {
    const body = bodyOf(security, "const closeAccount = async () => {");
    const claimsMissing = body.includes("لسه ما نزلش");
    const checksMessage = /could not find the function|does not exist/i.test(body);
    expect({ claimsMissing, checksMessage }).toEqual({ claimsMissing, checksMessage });
  });
});
