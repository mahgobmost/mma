import { describe, expect, it } from "vitest";
import { buildGenerationPrompt, parseGeneration, tagFor } from "./generate";

const defs = [
  { section_key: "audience", field_key: "persona", missing_question: "مين العميل؟" },
  { section_key: "audience", field_key: "pains", missing_question: "إيه الآلام؟" },
];

describe("buildGenerationPrompt", () => {
  it("names the product, the evidence and the fields", () => {
    const p = buildGenerationPrompt(defs, [{ field: "company.country", value: "مصر", tag: "FACT", source: "https://x" }], "ساعة T Ultra");
    expect(p.prompt).toContain("ساعة T Ultra");
    expect(p.prompt).toContain("company.country: مصر");
    expect(p.prompt).toContain("audience.persona");
    expect(p.system).toContain("ممنوع تخترع رقم");
  });
});

describe("parseGeneration", () => {
  it("reads a valid answer", () => {
    const r = parseGeneration('{"fields":[{"field":"audience.persona","value":"سيدة ٣٠–٤٥","confidence":70,"basis":"كلام الصفحة"}]}', defs);
    expect(r.fields).toHaveLength(1);
    expect(r.fields[0]?.confidence).toBe(70);
  });

  it("refuses a value with no basis instead of accepting a guess", () => {
    const r = parseGeneration('{"fields":[{"field":"audience.persona","value":"سيدة","confidence":80,"basis":""}]}', defs);
    expect(r.error).toContain("من غير أساس");
  });

  it("drops a field that is not in the catalogue", () => {
    const r = parseGeneration('{"fields":[{"field":"made.up","value":"x","confidence":10,"basis":"y"}]}', defs);
    expect(r.fields).toHaveLength(0);
  });

  it("names a missing fields key", () => {
    expect(parseGeneration('{"other":[]}', defs).error).toContain("fields");
  });

  it("skips an empty value: the model saying it cannot tell", () => {
    const r = parseGeneration('{"fields":[{"field":"audience.pains","value":"","confidence":0,"basis":"مفيش دليل"}]}', defs);
    expect(r.fields).toHaveLength(0);
    expect(r.error).toBeUndefined();
  });
});

describe("tagFor", () => {
  it("separates an inference from an assumption at 50", () => {
    expect(tagFor(50)).toBe("INFERENCE");
    expect(tagFor(49)).toBe("ASSUMPTION");
  });
});
