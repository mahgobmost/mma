import { describe, expect, it } from "vitest";
import { BACKUP_CODE_COUNT, looksLikeBackupCode, newBackupCodes, normalizeBackupCode } from "./backup-codes";

describe("الرموز الاحتياطية", () => {
  it("٨ رموز، كل واحد مختلف، وشكله ٥-٥", () => {
    const codes = newBackupCodes();
    expect(codes).toHaveLength(BACKUP_CODE_COUNT);
    expect(new Set(codes).size).toBe(BACKUP_CODE_COUNT);
    for (const code of codes) expect(code).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
  });

  it("التطبيع بيشيل الشرطات والمسافات ويوحّد الحروف", () => {
    expect(normalizeBackupCode(" abcde-fghjk ")).toBe("ABCDEFGHJK");
    expect(normalizeBackupCode("ABCDE FGHJK")).toBe("ABCDEFGHJK");
  });

  it("الشكل بيتفحص قبل أي دور في القاعدة", () => {
    expect(looksLikeBackupCode("ABCDE-FGHJK")).toBe(true);
    expect(looksLikeBackupCode("abcde-fghjk")).toBe(true);
    expect(looksLikeBackupCode("ABCDE-FGHJ")).toBe(false);
    expect(looksLikeBackupCode("ABCDE-FGHJ0")).toBe(false);
    expect(looksLikeBackupCode("ABCDE-FGHJL")).toBe(false);
  });

  it("مافيش حروف أو أرقام بتتلخبط في القراية (I L O U 0 1)", () => {
    const codes = newBackupCodes(40).join("");
    expect(codes).not.toMatch(/[ILOU01]/);
  });
});
