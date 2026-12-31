// A save on one screen erased a value another screen had stored.
//
// `options` lives in one jsonb on the page and three routes write into it. The page editor deleted
// `options.pixels` whenever its own pixel boxes were empty — and they are always empty on that screen — so
// a section save wiped the ids the settings screen had just saved. The database showed the scar: every page
// carried `options.pixels = {}`.
//
// The rule this guard holds: a key that is not in the request is not touched. Only a key the caller
// explicitly sent (present, even as null) may be removed, and only by the route that owns it.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files: string[] = [];
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.ts$/.test(name) && !/\.test\.ts$/.test(name)) files.push(path);
  }
};
walk(join(process.cwd(), "app/api"));

describe("مفيش كتابة بتمسح حقل مش بتاعها", () => {
  it("كل delete على مفتاح في options محروس بشرط إن الحقل اتبعت", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        const hit = line.match(/delete (?:next)?[Oo]ptions\.(\w+)/);
        if (!hit) return;
        const key = hit[1]!;
        // The few lines above must say the field was sent (`warrantySent`, `returnsDaysSent`, …). Without
        // that guard the delete runs on every save, whatever the caller asked for.
        const above = lines.slice(Math.max(0, index - 6), index).join("\n");
        if (!new RegExp(`${key}Sent`, "i").test(above)) offenders.push(`${file}:${index + 1} ${line.trim()}`);
      });
    }
    expect(offenders, offenders.join("\n")).toEqual([]);
  });

  it("حفظ الأقسام مابيشيلش البيكسلات", () => {
    const page = readFileSync(join(process.cwd(), "app/api/store/page-content/route.ts"), "utf8");
    expect(page).not.toMatch(/delete nextOptions\.pixels/);
    expect(page).toContain("if (Object.keys(nextPixels).length) nextOptions.pixels = nextPixels;");
  });
});
