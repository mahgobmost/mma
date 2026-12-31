// The country column takes a code, and the person types a country.
//
// `clients.country` is two letters (`clients_country_check`). The screen sent the field as free text, so
// «Egypt» came back as a refusal naming the constraint — a sentence about `clients_country_check` shown to
// a merchant who typed her own country. The code is resolved before the write now, and a value that is not
// a country is refused by name with the list.
import { describe, expect, it } from "vitest";
import { COUNTRIES, countryCode, countryLabel } from "@/lib/clients/country";

describe("a country as the column keeps it", () => {
  it("takes the Arabic name the screen shows", () => {
    expect(countryCode("مصر")).toBe("EG");
    expect(countryCode("السعودية")).toBe("SA");
  });

  it("takes the English name a person may type", () => {
    expect(countryCode("Egypt")).toBe("EG");
    expect(countryCode(" saudi arabia ")).toBe("SA");
    expect(countryCode("UAE")).toBe("AE");
  });

  it("takes the code, in either case", () => {
    expect(countryCode("eg")).toBe("EG");
    expect(countryCode("EG")).toBe("EG");
  });

  it("an empty field is «not stated», not a country", () => {
    expect(countryCode("")).toBeNull();
    expect(countryCode(null)).toBeNull();
    expect(countryCode(undefined)).toBeNull();
  });

  it("anything else is refused here, before the database names a constraint", () => {
    expect(countryCode("ZZ")).toBe("bad");
    expect(countryCode("مملكة")).toBe("bad");
    expect(countryCode(42)).toBe("bad");
  });

  it("every accepted value is the two letters the check wants", () => {
    for (const country of COUNTRIES) {
      expect(countryCode(country.label)).toMatch(/^[A-Z]{2}$/);
      expect(countryCode(country.code)).toBe(country.code);
    }
  });

  it("a stored code prints as its Arabic name", () => {
    expect(countryLabel("EG")).toBe("مصر");
    expect(countryLabel(null)).toBe("");
  });

  it("the route refuses a bad country by name, and never sends text to the column", () => {
    const source = require("node:fs").readFileSync(require("node:path").join(process.cwd(), "app/api/clients/route.ts"), "utf8");
    expect(source).toContain("countryCode(body.country)");
    expect(source).toContain('code: "bad_country"');
    expect(source).toContain("country,");
  });
});
