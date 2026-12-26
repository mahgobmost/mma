// The prompt hands the model readable text, never JSON: a value the model reads as
// {"price": "699"} comes back inside a copy field, and the judge caps raw JSON in a text field
// at 4. These tests hold the shape, not the wording.
import { describe, expect, it } from "vitest";
import { brainLine, readableValue } from "./brain-text";

describe("a brand-brain value reaches the model as text", () => {
  it("keeps a sentence as it is", () => {
    expect(readableValue("السعر ٦٩٩ جنيه والدفع عند الاستلام")).toBe("السعر ٦٩٩ جنيه والدفع عند الاستلام");
  });

  it("joins a flat list into one line without brackets", () => {
    const text = readableValue(["بطارية", "شاشة", "ضمان"]);
    expect(text).toBe("بطارية · شاشة · ضمان");
    expect(text).not.toContain("[");
  });

  it("writes an object as key: value pairs and keeps every key", () => {
    const text = readableValue({ price: "699", compare_at: "1300", shipping: "50" });
    expect(text).toBe("price: 699 · compare_at: 1300 · shipping: 50");
    expect(text).not.toContain("{");
    expect(text).not.toContain('"');
  });

  it("writes a list of objects as one line each", () => {
    const text = readableValue([{ name: "T Ultra", price: "699" }, { name: "T Pro", price: "999" }]);
    expect(text.split("\n")).toHaveLength(2);
    expect(text).toContain("name: T Ultra");
    expect(text).not.toContain("{");
  });

  it("nests without leaving a brace anywhere", () => {
    const text = readableValue({ offers: [{ code: "EID", value: "10%" }], notes: "خصم العيد" });
    expect(text).not.toContain("{");
    expect(text).not.toContain("}");
    expect(text).toContain("code: EID");
    expect(text).toContain("خصم العيد");
  });

  it("gives an empty value an empty string, not the word null", () => {
    expect(readableValue(null)).toBe("");
    expect(readableValue(undefined)).toBe("");
    expect(readableValue({})).toBe("");
  });

  it("keeps the field, the tag and the confidence on the line", () => {
    expect(brainLine("products.products", "FACT", { name: "T Ultra" }, "90")).toBe("- products.products [FACT/90]: name: T Ultra");
    expect(brainLine("audience.language", "FACT", "عامية مصرية")).toBe("- audience.language [FACT]: عامية مصرية");
  });
});
