// الحارس: الفوتر بخلفية الأكسنت ونصوصه فاتحة، ومفيش سوشيال ولا فورم اشتراك مخترع.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const footer = readFileSync(join(process.cwd(), "components/store/shell.tsx"), "utf8");

describe("الفوتر", () => {
  it("خلفية الأكسنت ونصوص ب٧٢٪", () => {
    expect(footer).toContain("background: theme.accent");
    expect(footer).toContain("72%");
  });

  it("عناوين ١٧/٧٠٠ ولينكات ١٤ بمسافة ٣٤px", () => {
    expect(footer).toContain("fontSize: 17");
    expect(footer).toContain("fontSize: 14");
    expect(footer).toContain("minHeight: 34");
  });

  it("شريط سفلي بحد فاتح", () => {
    expect(footer).toContain("14%, transparent");
  });

  it("مفيش فورم اشتراك ولا سوشيال", () => {
    expect(footer).not.toMatch(/newsletter|اشترك|subscribe/i);
    expect(footer).not.toMatch(/instagram|facebook|tiktok/);
  });
});
