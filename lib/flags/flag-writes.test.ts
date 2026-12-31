// A flag that did not move is a feature that did not ship.
//
// The organisation override and the new flag both read only `error`, and a refused write answers with no
// rows and no error: the switch said «اتفتح» while the organisation kept the old answer.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/flags/page.tsx"), "utf8");

describe("الأعلام", () => {
  it("الـupsert بيتقرا بعد الكتابة", () => {
    expect(source).toMatch(/\{ organization_id: orgId, flag_key: key, enabled, updated_at:[\s\S]{0,160}\.select\("flag_key"\)/);
    expect(source).toContain("العلم ماتغيّرش");
  });

  it("العلم الجديد بيتقرا بعد الكتابة", () => {
    expect(source).toMatch(/\.insert\(\{ key: draft\.key\.trim\(\), default_enabled: false[\s\S]{0,120}\.select\("key"\)/);
    expect(source).toContain("العلم ماتسجلش");
  });
});
