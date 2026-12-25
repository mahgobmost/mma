import { describe, expect, it } from "vitest";
import { ESSENTIAL, missingEssential, suggestFor } from "./ask";

describe("ESSENTIAL", () => {
  it("asks only for fields that block work, and each names what depends on it", () => {
    expect(ESSENTIAL.length).toBeGreaterThan(0);
    for (const item of ESSENTIAL) {
      expect(item.why.length).toBeGreaterThan(5);
      expect(item.unlocks.length).toBeGreaterThan(3);
    }
  });
});

describe("missingEssential", () => {
  it("drops a field that already has a value", () => {
    const missing = missingEssential({ "audience.persona": "سيدة ٣٠–٤٥" });
    expect(missing.find((f) => f.field === "audience.persona")).toBeUndefined();
    expect(missing.length).toBe(ESSENTIAL.length - 1);
  });
});

describe("suggestFor", () => {
  it("offers a persona built from the page's own words", () => {
    const s = suggestFor("audience.persona", { "audience.language": "شحن مجاني · الدفع عند الاستلام", "audience.trust_signals": "ضمان سنة" });
    expect(s?.value).toContain("ضمان سنة");
    expect(s?.evidence).toContain("صفحاته");
  });

  it("offers nothing when the page gives nothing", () => {
    expect(suggestFor("competitors.competitors", {})).toBeNull();
    expect(suggestFor("audience.persona", {})).toBeNull();
  });
});
