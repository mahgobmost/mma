import { describe, expect, it } from "vitest";
import { hashBackupCode, masterKey, openSecret, sealSecret } from "./crypto";

const MASTER = "test-master-key-0123456789";
const OTHER = "another-master-key-9876543210";

describe("تشفير سر TOTP", () => {
  it("بيتشفر ويترجع زي ما هو", async () => {
    const sealed = await sealSecret("JBSWY3DPEHPK3PXP", MASTER);
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain("JBSWY3DPEHPK3PXP");
    expect(await openSecret(sealed, MASTER)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("كل مرة بصيغة مختلفة — الـIV عشوائي", async () => {
    const first = await sealSecret("SAME", MASTER);
    const second = await sealSecret("SAME", MASTER);
    expect(first).not.toBe(second);
    expect(await openSecret(first, MASTER)).toBe("SAME");
    expect(await openSecret(second, MASTER)).toBe("SAME");
  });

  it("مفتاح غلط مايفتحش", async () => {
    const sealed = await sealSecret("JBSWY3DPEHPK3PXP", MASTER);
    await expect(openSecret(sealed, OTHER)).rejects.toBeTruthy();
  });

  it("أي عبث في النص بيرمي — مش بيرجع سر غلط", async () => {
    const sealed = await sealSecret("JBSWY3DPEHPK3PXP", MASTER);
    const [version, payload = ""] = sealed.split(".");
    const flipped = payload.slice(0, -4) + (payload.endsWith("AAAA") ? "BBBB" : "AAAA");
    await expect(openSecret(`${version}.${flipped}`, MASTER)).rejects.toBeTruthy();
    await expect(openSecret("v9.zzzz", MASTER)).rejects.toThrow("sealed_shape");
  });

  it("بصمة الرمز الاحتياطي ثابتة لنفس الرمز ومختلفة لغيره", async () => {
    const first = await hashBackupCode("ABCDEFGHJK", MASTER);
    expect(first).toBe(await hashBackupCode("ABCDEFGHJK", MASTER));
    expect(first).not.toBe(await hashBackupCode("ABCDEFGHJM", MASTER));
    expect(first).toMatch(/^[0-9a-f]{64}$/);
  });

  it("نفس الرمز بمفتاح تاني = بصمة تانية (البصمة مش SHA خام)", async () => {
    expect(await hashBackupCode("ABCDEFGHJK", MASTER)).not.toBe(await hashBackupCode("ABCDEFGHJK", OTHER));
  });
});

describe("masterKey", () => {
  it("بياخد المفتاح المخصص الأول", () => {
    expect(masterKey({ MFA_ENC_KEY: "dedicated-key-1234567", SUPABASE_SERVICE_KEY: "service-key-1234567" })).toEqual({
      ok: true,
      secret: "dedicated-key-1234567",
    });
  });

  it("وبعده سر الخدمة الموجود أصلًا", () => {
    expect(masterKey({ SUPABASE_SERVICE_KEY: "service-key-1234567" })).toEqual({ ok: true, secret: "service-key-1234567" });
  });

  it("ومفيش ولا واحد = سبب مكتوب، مش تخزين خام", () => {
    expect(masterKey({})).toEqual({ ok: false, reason: "mfa_key_missing" });
    expect(masterKey({ MFA_ENC_KEY: "short" })).toEqual({ ok: false, reason: "mfa_key_missing" });
  });
});
