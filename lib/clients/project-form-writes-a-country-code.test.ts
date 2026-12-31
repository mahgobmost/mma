// The first step of onboarding refused every Egyptian merchant.
//
// The project form defaulted the country box to «مصر», its own check accepted two characters, and the
// database then refused the row because `clients.country` keeps an ISO-2 code (`clients_country_check`).
// The screen printed the constraint's name to the person who typed her own country. Nothing about that
// path could succeed with the default value it shipped.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { countryCode } from "./country";

const page = readFileSync(join(process.cwd(), "app/projects/new/page.tsx"), "utf8");

describe("فورم المشروع بيكتب كود البلد", () => {
  it("«مصر» الافتراضية بتتحوّل لكود", () => {
    expect(countryCode("مصر")).toBe("EG");
    expect(countryCode("Egypt")).toBe("EG");
    expect(countryCode("eg")).toBe("EG");
    expect(countryCode("مصر ")).toBe("EG");
  });

  it("اللي مش بلد بيترفض قبل الكتابة، بالعربي", () => {
    expect(countryCode("سيبيريا")).toBe("bad");
    expect(page).toContain("البلد مش معروف");
    // The constraint's name never reaches a person again — a comment may say it, a message may not.
    expect(page).not.toContain('"clients_country_check"');
    expect(page).not.toContain("`clients_country_check`");
  });

  it("العميل بيتكتب من الباب اللي بيعرف البلد", () => {
    // The screen used to insert the row itself. `/api/clients` resolves the code and answers `bad_country`
    // with a sentence, so the conversion lives in one place for every screen that takes a country.
    expect(page).toContain('fetch("/api/clients"');
    expect(page).not.toContain('.from("clients")\n          .insert(');
    expect(page).not.toMatch(/from\("clients"\)[\s\S]{0,80}\.insert\(/);
    // The message the merchant reads is the route's, not the constraint's.
    expect(page).toContain("answer.message ?? ");
  });

  it("الكتابة بتبعت الكود مش النص", () => {
    expect(page).toContain('import { countryCode } from "@/lib/clients/country"');
    expect(page).toContain("countryCode(draft.country)");
    // The project row takes the code too, and the client row is written by the route from the typed text.
    expect(page).toContain("          country,");
    // The typed text goes to the route, which resolves it; the project row takes the code.
    expect(page).toContain("country: draft.country.trim()");
  });
});
