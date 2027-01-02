import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, checkTotp, hotp, newSecret, stepAt, totp } from "./totp";

// السر الرسمي من RFC 6238 (نفس سر RFC 4226 مكتوب نص): التست بيتأكد إن الحساب مش «شبه» صح، هو الصح.
const RFC_SECRET = "12345678901234567890";
const RFC_BASE32 = base32Encode(new TextEncoder().encode(RFC_SECRET));

describe("base32", () => {
  it("يفك ويرجع نفس البايتات", () => {
    const bytes = new TextEncoder().encode(RFC_SECRET);
    expect(base32Encode(bytes)).toBe(RFC_BASE32);
    expect([...base32Decode(RFC_BASE32)]).toEqual([...bytes]);
  });

  it("بيتجاهل المسافات والشرطات وحروف صغيرة", () => {
    expect([...base32Decode("gezd gnbv-gy3t qojq")]).toEqual([...base32Decode("GEZDGNBVGY3TQOJQ")]);
  });

  it("حرف بره الأبجدية بيرمي — مش بيرجع سر ناقص في السكوت", () => {
    expect(() => base32Decode("GEZD1NBV")).toThrow("base32_invalid");
    expect(() => base32Decode("")).toThrow("base32_empty");
  });
});

describe("TOTP (RFC 6238, SHA-1, 8 أرقام)", () => {
  const vectors: Array<[number, string]> = [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
    [20000000000, "65353130"],
  ];

  it.each(vectors)("الوقت %i → %s", async (seconds, expected) => {
    const key = base32Decode(RFC_BASE32);
    expect(await hotp(key, Math.floor(seconds / 30), 8)).toBe(expected);
  });

  it("الرمز 6 أرقام افتراضيًا", async () => {
    const code = await totp(RFC_BASE32, 1111111109 * 1000);
    expect(code).toHaveLength(6);
    expect(/^\d{6}$/.test(code)).toBe(true);
  });
});

describe("checkTotp", () => {
  const at = 1_700_000_000_000;

  it("يقبل الرمز الحالي ويرجّع خطوته", async () => {
    const code = await totp(RFC_BASE32, at);
    const answer = await checkTotp(RFC_BASE32, code, { atMs: at });
    expect(answer).toEqual({ ok: true, step: stepAt(at) });
  });

  it("يقبل رمز الخطوة اللي فاتت (نافذة ±١) — ساعة التليفون بتتأخر", async () => {
    const previous = await totp(RFC_BASE32, (stepAt(at) - 1) * 30_000);
    expect(await checkTotp(RFC_BASE32, previous, { atMs: at })).toEqual({ ok: true, step: stepAt(at) - 1 });
  });

  it("يرفض رمز خطوتين بعيد", async () => {
    const far = await totp(RFC_BASE32, (stepAt(at) - 3) * 30_000);
    expect(await checkTotp(RFC_BASE32, far, { atMs: at })).toEqual({ ok: false, reason: "mismatch" });
  });

  it("يرفض الشكل الغلط قبل ما يحسب أصلًا", async () => {
    expect(await checkTotp(RFC_BASE32, "12345", { atMs: at })).toEqual({ ok: false, reason: "shape" });
    expect(await checkTotp(RFC_BASE32, "abcdef", { atMs: at })).toEqual({ ok: false, reason: "shape" });
    expect(await checkTotp(RFC_BASE32, "", { atMs: at })).toEqual({ ok: false, reason: "shape" });
  });

  it("نفس الرمز بعد ما اتقبل = مرفوض (منع إعادة الاستخدام)", async () => {
    const code = await totp(RFC_BASE32, at);
    const step = stepAt(at);
    expect(await checkTotp(RFC_BASE32, code, { atMs: at, lastStep: step })).toEqual({ ok: false, reason: "replayed" });
    // ورمز الخطوة اللي فاتت كمان مرفوض لو الخطوة الأحدث اتقبلت.
    const older = await totp(RFC_BASE32, (step - 1) * 30_000);
    expect(await checkTotp(RFC_BASE32, older, { atMs: at, lastStep: step })).toEqual({ ok: false, reason: "replayed" });
  });

  it("الخطوة الجديدة بتتقبل بعد القديمة", async () => {
    const next = await totp(RFC_BASE32, (stepAt(at) + 1) * 30_000);
    expect(await checkTotp(RFC_BASE32, next, { atMs: at, lastStep: stepAt(at) })).toEqual({ ok: true, step: stepAt(at) + 1 });
  });
});

describe("newSecret", () => {
  it("١٦٠ بت بصيغة Base32 ومقروء", () => {
    const secret = newSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect([...base32Decode(secret)]).toHaveLength(20);
  });

  it("سرين مختلفين", () => {
    expect(newSecret()).not.toBe(newSecret());
  });
});
