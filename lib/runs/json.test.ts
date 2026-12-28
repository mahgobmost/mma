import { describe, expect, it } from "vitest";
import { extractJson } from "./json";

describe("a brace inside a copy line", () => {
  it("keeps the object whole", () => {
    const text = '{"summary":"سعر {٦٩٩}","recommendations":["اطلبيها"]}';
    expect(extractJson(text)).toEqual({ summary: "سعر {٦٩٩}", recommendations: ["اطلبيها"] });
  });
  it("stops at the object even when prose follows it", () => {
    const text = 'خلاص: {"a":1} وده اللي عندي {مش JSON}';
    expect(extractJson(text)).toEqual({ a: 1 });
  });
});
