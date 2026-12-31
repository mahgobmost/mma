// «500» in an empty field is a placeholder, and it was painted like a value.
//
// The kit's inputs carry their look inline and no class, so `.field-input::placeholder` never reached them:
// the example was the same colour as a saved number. A merchant read «500» as «already saved», pressed
// «احفظ» on a field she never filled, and the shipping stayed what it was.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

function screens(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...screens(path));
    else if (entry.name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

describe("مثال مش رقم محفوظ", () => {
  it("مفيش خانة placeholder بيبان كأنه قيمة محفوظة", () => {
    const bare = screens("app")
      .flatMap((path) => {
        const source = read(path);
        return [...source.matchAll(/placeholder="(\d[\d,.\s]*|[٠-٩]+)"/g)].map((match) => `${path}: ${match[0]}`);
      });
    expect(bare).toEqual([]);
  });

  it("الـplaceholder باهت في كل مكان، حتى في حقول الكِت اللي مالهاش كلاس", () => {
    const css = read("app/globals.css");
    expect(css).toContain("input::placeholder,");
    expect(css).toContain("textarea::placeholder");
    // أفتح من نص القيمة، ومكتوب إنه مثال.
    expect(css).toMatch(/input::placeholder,\s*\ntextarea::placeholder \{\s*\n\s*color: var\(--text-muted\);\s*\n\s*opacity: 0\.\d+/);
  });
});
