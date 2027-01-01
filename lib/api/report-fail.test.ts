// قاعدة الرفض: الجملة العربية للشاشة، ونص القاعدة الخام في `detail`.
//
// العطل اللي بيمنعه: `variants_read_failed` رجعت لوحدها، والسبب الحقيقي كان «Request headers too
// large». ساعة كاملة ضاعت في تخمين السبب — الصفحات؟ الموجة؟ الفهرس؟ — والرد مكانش فيه ولا كلمة عن
// السبب الحقيقي.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fail, rawDetail } from "./report-fail";

const root = process.cwd();

describe("الرفض بيقول السبب", () => {
  it("نص القاعدة الخام بيتقرا من نص أو من { message } أو من Error", () => {
    expect(rawDetail("Request headers too large")).toBe("Request headers too large");
    expect(rawDetail({ message: "column does not exist" })).toBe("column does not exist");
    expect(rawDetail(new Error("timeout"))).toBe("timeout");
    expect(rawDetail(null)).toBeNull();
    expect(rawDetail({})).toBeNull();
    expect(rawDetail("   ")).toBeNull();
  });

  it("الرد فيه detail لما فيه سبب، ومش فيه لما مفيش", async () => {
    const withDetail = await fail(400, "read_failed", "مقدرناش نكمّل الطلب.", { message: "Request headers too large" }).json();
    expect(withDetail).toMatchObject({ ok: false, code: "read_failed", message: "مقدرناش نكمّل الطلب.", detail: "Request headers too large" });
    const without = await fail(400, "bad_range", "تاريخ النهاية قبل تاريخ البداية.").json();
    expect(without).toMatchObject({ ok: false, code: "bad_range" });
    expect("detail" in without).toBe(false);
  });

  it("مفيش راوت في التقارير بيعرّف fail بنفسه — كلهم على التعريف الواحد", () => {
    const routes = readdirSync(join(root, "app/api/reports"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `app/api/reports/${entry.name}/route.ts`);
    expect(routes.length).toBeGreaterThan(0);
    for (const path of routes) {
      const text = readFileSync(join(root, path), "utf8");
      expect(text, `${path} لسه بيعرّف fail محلي`).not.toMatch(/function fail\(/);
      expect(text, `${path} مش مستورد الرفض المشترك`).toMatch(/from "@\/lib\/api\/report-fail"/);
    }
  });
});
