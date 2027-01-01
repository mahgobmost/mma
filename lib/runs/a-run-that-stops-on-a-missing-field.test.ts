// التشغيل كمل ٣ مراحل على مدخلات ناقصة: `agent_8` طلب الفئة والبلد والمنافسين، والسلسلة بنَت تموضع
// واستراتيجية على ولا حاجة. البوابة: حقل أساسي ناقص = وقوف وطلب، مش كلام.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { blockingMissing } from "./input-gate";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("بوابة الحقول الناقصة", () => {
  it("مرحلة طلبت الفئة والبلد والتشغيل بيقف عليهم", () => {
    const blocked = blockingMissing(["محتاج الفئة والبلد والمنافسين قبل أي شغل"], ["company.brand_name"]);
    expect(blocked.map((row) => row.field)).toEqual(["company.country", "company.category"]);
    expect(blocked.map((row) => row.label)).toEqual(["البلد", "المجال"]);
  });

  it("والحقل اللي البراند برين فيه قيمة مش ناقص", () => {
    expect(blockingMissing(["محتاج البلد"], ["company.country"])).toEqual([]);
  });

  it("والطلب اللي مش حقل أساسي مايوقفش التشغيل", () => {
    expect(blockingMissing(["محتاج الشعار والألوان"], [])).toEqual([]);
    expect(blockingMissing([], [])).toEqual([]);
    expect(blockingMissing(null, [])).toEqual([]);
  });

  it("واسم الحقل بالإنجليزي بيتطابق زي العربي", () => {
    expect(blockingMissing(["missing company.category and audience.persona"], []).map((row) => row.field)).toEqual(["company.category", "audience.persona"]);
  });

  it("والراوت بيوقف الرن بدل ما يكمّل", () => {
    const route = read("app/api/runs/route.ts");
    expect(route).toContain("blockingMissing(");
    expect(route).toContain('code: "needs_input"');
  });

  it("وبيسأل مرة واحدة: اللي المرحلة طلبته + كل حقل أساسي لسه فاضي", () => {
    const route = read("app/api/runs/route.ts");
    expect(route).toContain("REQUIRED_FIELDS.filter((need) => !filled.includes(need.field))");
    expect(route).toContain("all.findIndex((other) => other.field === need.field) === at");
  });
});
