// الحارس: ملف التصدير مايتبعتش لو مش هيطلع كامل — لا بقطع، ولا بعدّ فشل.
import { describe, expect, it } from "vitest";
import { MAX_CSV_ROWS, exportDecision } from "./export-limit";

describe("exportDecision", () => {
  it("streams a window it can finish", () => {
    expect(exportDecision({ count: 5638, error: null })).toEqual({ kind: "stream", total: 5638 });
  });

  it("refuses the whole window before the first byte when it is too big", () => {
    const decision = exportDecision({ count: 100000, error: null });
    expect(decision.kind).toBe("refuse");
    if (decision.kind !== "refuse") return;
    expect(decision.status).toBe(413);
    expect(decision.code).toBe("export_too_large");
    expect(decision.message).toContain("100,000");
    expect(decision.message).toContain(MAX_CSV_ROWS.toLocaleString("en-US"));
  });

  it("refuses when the count itself failed: an unknown length is not a short file", () => {
    const decision = exportDecision({ count: null, error: "timeout" });
    expect(decision.kind).toBe("refuse");
    if (decision.kind !== "refuse") return;
    expect(decision.status).toBe(503);
  });

  it("refuses at the boundary, not one row later", () => {
    expect(exportDecision({ count: MAX_CSV_ROWS, error: null }).kind).toBe("stream");
    expect(exportDecision({ count: MAX_CSV_ROWS + 1, error: null }).kind).toBe("refuse");
  });
});
