// الحارس: قيمة مرفوضة في حقل رقمي ليها رسالة قبل الحفظ، مش حقل أحمر ساكت.
import { describe, expect, it } from "vitest";
import { fieldIssue, firstIssue } from "./field-issue";

describe("a number field that is wrong", () => {
  it("says why zero is not a quantity", () => {
    const message = fieldIssue("order.quantity", "0");
    expect(message).toBeTruthy();
    expect(message).toContain("الكمية");
  });

  it("refuses negatives, fractions and anything past the ceiling", () => {
    for (const raw of ["-1", "1.5", "1000"]) {
      expect(fieldIssue("order.quantity", raw), raw).toBeTruthy();
    }
  });

  it("says nothing about a value that is fine, or about an empty box", () => {
    expect(fieldIssue("order.quantity", "2")).toBeNull();
    expect(fieldIssue("order.quantity", "")).toBeNull();
  });

  it("names the first wrong field so the button can carry the reason", () => {
    const issue = firstIssue([
      { field: "quantity", rule: "order.quantity", value: "0" },
      { field: "unitPrice", rule: "order.unit_price", value: "10" },
    ]);
    expect(issue?.field).toBe("quantity");
    expect(issue?.message).toContain("الكمية");
  });
});
