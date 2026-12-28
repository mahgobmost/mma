import { describe, expect, it } from "vitest";
import { extractJson, lenientJson } from "./json";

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

describe("lenient parsing", () => {
  it("reads an object with a smart quote and a trailing comma", () => {
    const text = '{"summary":"ساعة “تعيش” معاك","recommendations":["أ","ب",],}';
    expect(lenientJson(text)).toEqual({ summary: 'ساعة "تعيش" معاك', recommendations: ["أ", "ب"] });
  });
  it("returns null rather than throwing on real damage", () => {
    expect(lenientJson("{\"a\": ")).toBeNull();
  });
});
