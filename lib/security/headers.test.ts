import { describe, expect, it } from "vitest";
import { CSP_ENFORCED, CSP_REPORT_ONLY, SECURITY_HEADERS, applySecurityHeaders, securityHeaders } from "./headers";

const value = (key: string) => securityHeaders().find((header) => header.key === key)?.value ?? "";

describe("هيدرات الأمان", () => {
  it("كل هيدر أساسي موجود بقيمته", () => {
    const keys = SECURITY_HEADERS.map((header) => header.key);
    for (const key of [
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "Cross-Origin-Opener-Policy",
    ]) {
      expect(keys).toContain(key);
    }
    expect(value("X-Content-Type-Options")).toBe("nosniff");
    expect(value("X-Frame-Options")).toBe("SAMEORIGIN");
  });

  it("HSTS سنتين على الأقل وبلا preload على نطاق مشترك", () => {
    const hsts = value("Strict-Transport-Security");
    const maxAge = Number(hsts.match(/max-age=(\d+)/)?.[1] ?? 0);
    expect(maxAge).toBeGreaterThanOrEqual(31536000);
    expect(hsts).not.toContain("preload");
  });

  it("السياسة المفرضة مافيها unsafe-inline ولا unsafe-eval", () => {
    expect(CSP_ENFORCED).toContain("frame-ancestors 'self'");
    expect(CSP_ENFORCED).toContain("object-src 'none'");
    expect(CSP_ENFORCED).toContain("base-uri 'self'");
    expect(CSP_ENFORCED).not.toContain("unsafe-inline");
    expect(CSP_ENFORCED).not.toContain("unsafe-eval");
  });

  it("سياسة التقرير بتوجّه التقارير لراوتنا", () => {
    expect(CSP_REPORT_ONLY).toContain("report-uri /api/csp-report");
    expect(value("Content-Security-Policy-Report-Only")).toBe(CSP_REPORT_ONLY);
  });

  it("التطبيق بيحط كل الهيدرات وبيفضل زي ما هو لو اتنده تاني", () => {
    const headers = new Headers({ "x-existing": "1" });
    applySecurityHeaders(headers);
    expect(headers.get("x-existing")).toBe("1");
    for (const header of securityHeaders()) expect(headers.get(header.key)).toBe(header.value);
    const before = headers.get("content-security-policy");
    applySecurityHeaders(headers);
    expect(headers.get("content-security-policy")).toBe(before);
  });
});
