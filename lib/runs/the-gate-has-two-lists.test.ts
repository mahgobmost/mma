// شاشة واحدة بـ١٤ حقل هي نفس الحاجز اللي هربنا منه، في مكان تاني. المجموعتين: «لازم عشان نكمّل» (اللي
// المرحلة طلبته فعلًا) و«بيحسّن النتيجة» (الباقي، ظاهر ومش شرط)، وكل حقل بيقول ليه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REQUIRED_FIELDS } from "../brand/required-fields";

const ui = readFileSync(join(process.cwd(), "components/start-run.tsx"), "utf8");
const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");
const state = readFileSync(join(process.cwd(), "app/api/runs/state/route.ts"), "utf8");

describe("البوابة بمجموعتين", () => {
  it("الشرط هو اللي المرحلة طلبته، والباقي «بيحسّن النتيجة»", () => {
    expect(route).toContain("optionalFields: optional");
    expect(ui).toContain("بيحسّن النتيجة");
    expect(state).toContain("optionalFields");
  });

  it("وكل حقل أساسي بيقول ليه", () => {
    for (const need of REQUIRED_FIELDS) {
      expect(need.why, need.field).toBeTruthy();
      expect(need.why.length).toBeGreaterThan(10);
    }
    expect(ui).toContain("need.why");
  });

  it("والحقول الاختيارية بتتحفظ برضه لما المستخدم يكتبها", () => {
    expect(ui).toContain("[...needs, ...optional]");
  });

  it("والدرجة الضعيفة بتقول سببها", () => {
    const outputs = readFileSync(join(process.cwd(), "components/outputs/run-outputs.tsx"), "utf8");
    expect(outputs).toContain("لأن الحقول دي ناقصة");
  });
});
