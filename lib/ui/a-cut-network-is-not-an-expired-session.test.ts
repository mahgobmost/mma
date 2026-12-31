// «الجلسة انتهت» بتتقال لما السيرفر يرفض الجلسة (401/403) — مش لما الشبكة تقطع. `/domains` كانت بتقرا
// جلسة فاضية (التجديد ماقدرش يشتغل والشبكة واقفة) وتقول «الجلسة انتهت»، فالمستخدم بيعمل خروج ودخول
// ويدوّر على مشكلة في حسابه مالهاش وجود.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { humanError, humanWriteError } from "./error-text";

const root = process.cwd();
const domains = readFileSync(join(root, "app/domains/page.tsx"), "utf8");
const team = readFileSync(join(root, "components/team-invites.tsx"), "utf8");

function bodyOf(source: string, signature: string): string {
  const start = source.indexOf(signature);
  expect({ signature, found: start >= 0 }).toEqual({ signature, found: true });
  const lines = source.slice(start).split("\n");
  const indent = (lines[0] ?? "").match(/^\s*/)?.[0] ?? "";
  const out = [lines[0] ?? ""];
  for (const line of lines.slice(1)) {
    if (line === `${indent}}` || line === `${indent}};`) break;
    out.push(line);
  }
  return out.join("\n");
}

describe("قطع الشبكة مش جلسة منتهية", () => {
  it("قطع الشبكة بيقول «النت قطع» ومش «الجلسة»", () => {
    const said = humanError(new TypeError("Failed to fetch"));
    expect(said).toContain("النت قطع");
    expect(said).not.toContain("الجلسة");
  });

  it("الجلسة بتنتهي بس لما السيرفر يقول كده", () => {
    expect(humanError({ message: "JWT expired" })).toContain("الجلسة");
    expect(humanWriteError({ message: "invalid jwt" })).toContain("الجلسة");
  });

  it("/domains مابتقولش «الجلسة انتهت» على فشل مش 401", () => {
    const body = bodyOf(domains, "const add = async");
    // التعليق بيحكي الرسالة القديمة، فالممنوع هو النص اللي بيتعرض فعلًا.
    expect(/text:\s*"الجلسة انتهت/.test(body)).toBe(false);
    expect(body.includes("catch")).toBe(true);
    expect(body.includes("navigator.onLine")).toBe(true);
  });

  it("«اعملي دعوة» و«إلغاء الدعوة» بيمسكوا الفشل ويقولوه", () => {
    const inviteBody = bodyOf(team, "async function invite()");
    expect(inviteBody.includes("catch")).toBe(true);
    expect(inviteBody.includes("الدعوة ماتعملتش")).toBe(true);
    const revokeBody = bodyOf(team, "async function revoke(id: string)");
    expect(revokeBody.includes("catch")).toBe(true);
    expect(revokeBody.includes("الدعوة ماتلغتش")).toBe(true);
  });
});
