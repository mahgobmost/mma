// مفيش مرحلة بتفضل `running` بعد ما الرن يخلص.
//
// العيب اللي اتقاس: المرحلة اللي بتوقف الرن كانت تفضل `status=running` في القاعدة بينما الرن `failed` —
// صف بيقول «شغالة» على رن ميت، والشاشة بتصدّقه. نفس الحاجة لما الرن يخلص `done` بمرحلة مفتوحة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");
const cancel = readFileSync(join(process.cwd(), "app/api/runs/cancel/route.ts"), "utf8");

/** كل مرة بنقفل الرن فيها، لازم يكون معاها قفل المراحل الشغالة. */
function sweeps(source: string): number {
  return (source.match(/\.eq\("status", "running"\)/g) ?? []).length;
}

describe("المراحل بتتقفل مع الرن", () => {
  it("مسار الفشل والمسار المتجمّد ومسار النجاح — تلاتة في الراوت", () => {
    expect(sweeps(route)).toBeGreaterThanOrEqual(3);
  });

  it("والإيقاف اليدوي كمان", () => {
    expect(sweeps(cancel)).toBeGreaterThanOrEqual(1);
    expect(cancel).toContain('status: "flagged"');
  });

  it("والسبب بيتكتب على المرحلة، مش سايبه بلا حكاية", () => {
    expect(route).toContain("الرن خلص والمرحلة ماسجلتش خلاصتها");
  });
});
