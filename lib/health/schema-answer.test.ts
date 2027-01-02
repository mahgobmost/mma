import { describe, expect, it } from "vitest";
import { publicSchemaAnswer } from "./schema-answer";

describe("رد فحص المخطط للزائر", () => {
  it("بيقول إنه مافحصش", () => {
    const answer = publicSchemaAnswer();
    expect(answer.ok).toBe(true);
    expect(answer.checked).toBe(false);
  });

  it("بيشرح السبب بدل ما يسيب الحقل يتفسّر غلط", () => {
    expect(publicSchemaAnswer().message).toContain("السر");
  });

  it("مابيسرّبش أي اسم جدول أو عمود", () => {
    const text = JSON.stringify(publicSchemaAnswer());
    for (const name of ["landing_orders", "store_products", "workspace_id", "column"]) {
      expect(text).not.toContain(name);
    }
  });
});
