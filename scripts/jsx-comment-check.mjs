// A `//` comment inside JSX is printed to the customer.
//
// It happened on a live product page: two `//` lines above the product's heading rendered as a sentence
// on the page. `tsc` cannot see it — to TypeScript those are JSX text nodes, which are legal. ESLint's
// `react/jsx-no-comment-textnodes` catches it, but this project has no ESLint install, so this script
// is the check that runs in `npm run lint` instead.
//
// The shape it looks for: a line that is only a comment, whose previous non-blank line closes an
// opening tag (`>`), a self-closing tag (`/>`), or an expression (`)}`), and whose next non-blank line
// opens a tag. That is exactly the accident, and a comment above code rarely looks like this.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOTS = ["app", "components", "lib"];
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (name === "node_modules" || name === ".next") continue;
    if (statSync(path).isDirectory()) walk(path);
    else if (path.endsWith(".tsx")) files.push(path);
  }
};
for (const root of ROOTS) {
  try {
    walk(root);
  } catch {
    /* a folder that does not exist is not a failure */
  }
}

const problems = [];
for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line.startsWith("//")) continue;
    let before = i - 1;
    while (before >= 0 && lines[before].trim() === "") before -= 1;
    let after = i + 1;
    while (after < lines.length && lines[after].trim() === "") after += 1;
    if (before < 0 || after >= lines.length) continue;
    const prev = lines[before].trimEnd();
    const next = lines[after].trimStart();
    const opensTag = prev.endsWith(">") || prev.endsWith(")}") || prev.endsWith("/>");
    if (!opensTag) continue;
    if (!next.startsWith("<") && !next.startsWith("{")) continue;
    problems.push(`${relative(process.cwd(), file)}:${i + 1}`);
  }
}

if (problems.length) {
  console.error(`JSX comment printed as text (${problems.length}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error("Wrap it in {/* … */}.");
  process.exit(1);
}
console.log(`jsx-comment-check: clean (${files.length} files)`);
