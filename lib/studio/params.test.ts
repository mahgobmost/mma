// A setting the editor shows but the preview never receives is a control that does nothing on the
// screen the merchant is looking at. Twenty-four colour pickers were exactly that: the studio put them
// in the URL and the preview route ignored them, so the page only changed after publishing.
import { describe, expect, it } from "vitest";
import { FIELDS } from "../landing/schema";
import { optionsFromParams } from "../../app/api/landing/preview/route";

// A setting that is not an option of its own. The ready-made order is a shortcut for the order list:
// picking it writes `order`, and `order` is what the page reads. Sending the name to the renderer would
// be sending a key nothing reads, which is the bug this test exists to catch.
const WRITES_ANOTHER_KEY: Record<string, string> = { orderPreset: "order" };

describe("every setting reaches the renderer", () => {
  it("survives the trip through the URL", () => {
    const missing: string[] = [];
    for (const field of FIELDS) {
      // Copy slots travel through applyCopyOverrides, not through the render options.
      if (/^(t_|x_)/.test(field.key)) continue;
      if (WRITES_ANOTHER_KEY[field.key]) continue;
      const numeric = field.type === "range";
      const sample = field.type === "toggle" ? "false" : numeric ? "7" : field.type === "color" ? "#123456" : "sample";
      const options = optionsFromParams(new URLSearchParams({ [field.key]: sample })) as Record<string, unknown>;
      if (!(field.key in options)) missing.push(field.key);
    }
    console.log(`[params] ${FIELDS.length} حقل · ${missing.length} مش واصل`);
    expect(missing).toEqual([]);
  });
});
