import { describe, expect, it } from "vitest";
import { CSP_REPORT_ONLY, SECURITY_HEADERS, applySecurityHeaders, cspEnforced, cspModeFor, securityHeaders } from "./headers";

const NONCE = "test-nonce-123";

const value = (key: string) => securityHeaders("app", NONCE).find((header) => header.key === key)?.value ?? "";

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

  it("السياسة المفروضة بتمنع السكربتات: nonce، ومفيش unsafe-inline", () => {
    const csp = cspEnforced("app", NONCE);
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    // `script-src` بقى موجود في المفروضة، ومعاه nonce الرد ده.
    expect(csp).toMatch(/script-src[^;]*'nonce-test-nonce-123'/);
    // واللي كان بيسيب XSS يشتغل اتشال من السكربتات.
    const scriptSrc = csp.split(";").map((part) => part.trim()).find((part) => part.startsWith("script-src")) ?? "";
    expect(scriptSrc).not.toContain("unsafe-inline");
    // ومضيفين التحليلات بالاسم، مش بصلاحية inline.
    expect(scriptSrc).toContain("https://www.googletagmanager.com");
    expect(scriptSrc).toContain("https://connect.facebook.net");
    expect(scriptSrc).toContain("https://analytics.tiktok.com");
  });

  it("كل رد ليه nonce مختلف، والقيمة بتوصل للهيدر", () => {
    const a = cspEnforced("app", "nonce-a");
    const b = cspEnforced("app", "nonce-b");
    expect(a).not.toBe(b);
    expect(value("Content-Security-Policy")).toContain("'nonce-test-nonce-123'");
  });

  it("التقارير بتوصل من السياسة المفروضة، ومفيش سياسة تقرير أوسع جنبها", () => {
    // الهيدر ده كان بيحمل سياسة أوسع من المفروضة، فالتقارير كانت بتقيس سياسة متجاوَزة.
    expect(value("Content-Security-Policy")).toContain("report-uri /api/csp-report");
    expect(securityHeaders("app", NONCE).some((header) => header.key.toLowerCase() === "content-security-policy-report-only")).toBe(false);
  });

  it("التطبيق بيحط كل الهيدرات وبيفضل زي ما هو لو اتنده تاني", () => {
    const headers = new Headers({ "x-existing": "1" });
    applySecurityHeaders(headers, "app", NONCE);
    expect(headers.get("x-existing")).toBe("1");
    for (const header of securityHeaders("app", NONCE)) expect(headers.get(header.key)).toBe(header.value);
    const before = headers.get("content-security-policy");
    applySecurityHeaders(headers, "app", NONCE);
    expect(headers.get("content-security-policy")).toBe(before);
  });
});

describe("القرار مقسوم بالمسار", () => {
  it("شاشات التطبيق: nonce وبلا unsafe-inline · المتجر: inline مسموح", () => {
    const app = cspEnforced("app", "n1");
    const store = cspEnforced("store", "");
    const scriptOf = (csp: string) => csp.split(";").map((p) => p.trim()).find((p) => p.startsWith("script-src")) ?? "";
    expect(scriptOf(app)).toContain("'nonce-n1'");
    expect(scriptOf(app)).not.toContain("unsafe-inline");
    expect(scriptOf(store)).toContain("unsafe-inline");
    expect(scriptOf(store)).not.toContain("nonce-");
    // وباقي التوجيهات مفروضة على الاتنين — القرار في السكربت بس.
    for (const csp of [app, store]) {
      expect(csp).toContain("frame-ancestors 'self'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("connect-src 'self' https://*.supabase.co");
    }
  });

  it("ومسارات المتجر واللاندنج هي اللي بتاخد وضع المتجر", () => {
    expect(cspModeFor("/s/qa-store")).toBe("store");
    expect(cspModeFor("/l/abc")).toBe("store");
    expect(cspModeFor("/offline")).toBe("store");
    expect(cspModeFor("/dashboard")).toBe("app");
    expect(cspModeFor("/api/orders/status")).toBe("app");
  });
});
