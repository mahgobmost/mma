import { describe, expect, it } from "vitest";
import { summariseCspReport } from "./csp-report";

describe("تقرير CSP", () => {
  it("بيقرا الشكل القديم", () => {
    const line = summariseCspReport({
      "csp-report": {
        "effective-directive": "script-src-elem",
        "blocked-uri": "https://evil.example/x.js",
        "document-uri": "https://mma.example/s/shop",
        "line-number": 12,
      },
    });
    expect(line).toBe("directive=script-src-elem blocked=https://evil.example/x.js page=https://mma.example/s/shop line=12");
  });

  it("بيقرا الشكل الجديد (reports+json)", () => {
    const line = summariseCspReport([
      { type: "csp-violation", body: { effectiveDirective: "img-src", blockedURL: "https://cdn.example/a.png", documentURL: "https://mma.example/" } },
    ]);
    expect(line).toContain("directive=img-src");
    expect(line).toContain("blocked=https://cdn.example/a.png");
  });

  it("بيمنع تزوير سطر لوج", () => {
    const line = summariseCspReport({
      "csp-report": { "effective-directive": "script-src", "blocked-uri": "x\n[info] تم اختراق النظام\u0000" },
    });
    expect(line).not.toContain("\n");
    expect(line).not.toContain("\u0000");
    expect(line).toContain("directive=script-src");
  });

  it("بيقصّ القيم الطويلة", () => {
    const line = summariseCspReport({ "csp-report": { "effective-directive": "a".repeat(5000) } }) ?? "";
    expect(line.length).toBeLessThan(260);
  });

  it("شكل مش مفهوم = null، مش استثناء", () => {
    expect(summariseCspReport(null)).toBeNull();
    expect(summariseCspReport("hello")).toBeNull();
    expect(summariseCspReport({})).toBeNull();
  });
});
