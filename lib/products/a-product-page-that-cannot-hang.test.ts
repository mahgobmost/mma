// الحارس: قراية المنتج بترجّع نتيجة أو سبب — وعمرها ما تسيب الشاشة على الهياكل.
import { describe, expect, it } from "vitest";
import { readProductRow } from "./read-a-product";

const human = (error: unknown) => `مقدرناش نقرا المنتج: ${String((error as { message?: string })?.message ?? error)}`;

describe("readProductRow", () => {
  it("returns the row when the read lands", async () => {
    const out = await readProductRow(async () => ({ data: { id: "p1" }, error: null }), human);
    expect(out).toEqual({ state: "ready", row: { id: "p1" } });
  });

  it("returns a sentence when the database refuses the read", async () => {
    const out = await readProductRow(async () => ({ data: null, error: { message: "column does not exist" } }), human);
    expect(out.state).toBe("error");
    if (out.state !== "error") return;
    expect(out.message).toContain("column does not exist");
  });

  it("returns a sentence when the read throws instead of answering", async () => {
    const out = await readProductRow(async () => {
      throw new Error("supabase_not_configured");
    }, human);
    expect(out.state).toBe("error");
  });

  it("a missing row is «ready with nothing», not an error and not a hang", async () => {
    const out = await readProductRow(async () => ({ data: null, error: null }), human);
    expect(out).toEqual({ state: "ready", row: null });
  });
});
