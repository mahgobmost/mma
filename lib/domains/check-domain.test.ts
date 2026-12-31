import { describe, expect, it } from "vitest";
import { checkDomain } from "./check-domain";

describe("الدومين", () => {
  it("لينك كامل بيترفض وبيكشف الدومين اللي جواه", () => {
    const check = checkDomain("https://x.com/path");
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.code).toBe("url");
      expect(check.message).toContain("x.com");
      expect(check.message).toContain("لينك مش دومين");
    }
  });

  it("لينك من غير مسار كمان بيترفض — مفيش تحويل في السر", () => {
    const check = checkDomain("http://shop.example.com");
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.code).toBe("url");
  });

  it("بورت أو مسار أو استعلام كلهم لينك", () => {
    expect(checkDomain("shop.example.com:8080").ok).toBe(false);
    expect(checkDomain("shop.example.com/store").ok).toBe(false);
    expect(checkDomain("shop.example.com?a=1").ok).toBe(false);
  });

  it("«abc» و«not a domain» مرفوضين", () => {
    expect(checkDomain("abc").ok).toBe(false);
    expect(checkDomain("not a domain").ok).toBe(false);
  });

  it("شرطة في الأول أو الآخر، أو نقطتين ورا بعض، مرفوضين", () => {
    expect(checkDomain("-shop.example.com").ok).toBe(false);
    expect(checkDomain("shop-.example.com").ok).toBe(false);
    expect(checkDomain("shop..example.com").ok).toBe(false);
  });

  it("امتداد أرقام أو امتداد حرف واحد مرفوض", () => {
    expect(checkDomain("shop.123").ok).toBe(false);
    expect(checkDomain("shop.x").ok).toBe(false);
  });

  it("دومين سليم بيتشال منه المسافات ويتصغّر، من غير أي تغيير تاني", () => {
    const check = checkDomain("  Shop.Example.COM  ");
    expect(check.ok).toBe(true);
    if (check.ok) expect(check.domain).toBe("shop.example.com");
  });

  it("sub.domain سليم", () => {
    const check = checkDomain("a.b.example.co.uk");
    expect(check.ok).toBe(true);
  });
});
