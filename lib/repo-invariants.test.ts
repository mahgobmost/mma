// Invariants about the repo itself, so drift shows up as a failing test instead of as a surprise later.
//
// These read files, not the network: they answer questions nobody remembers to check by hand — is a
// migration number missing, does the smoke list point at a screen that no longer exists, is a stage in
// the chain without an order, did anything outside the studio folder start importing studio code.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { STAGE_ORDER } from "./runs/dependencies";
import { STAGE_CONTRACT } from "./runs/execute";

const root = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (["node_modules", ".next", ".open-next", ".git"].includes(entry.name)) continue;
      walk(path, out);
    } else if (/\.(ts|tsx|mjs)$/.test(entry.name)) out.push(path);
  }
  return out;
}

describe("migrations are numbered without a gap", () => {
  it("runs from 0001 to the highest number with nothing missing", () => {
    const numbers = readdirSync(join(root, "supabase/migrations"))
      // A rollback script is not a migration: it shares its pair's number on purpose.
      .filter((name) => /^\d{4}_.*\.sql$/.test(name) && !name.endsWith(".rollback.sql"))
      .map((name) => Number(name.slice(0, 4)))
      .sort((a, b) => a - b);
    expect(numbers.length).toBeGreaterThan(0);
    const highest = numbers[numbers.length - 1]!;
    // الفجوة الوحيدة المسموحة هي اللي معلنة في `supabase/migrations/BASELINE.md` بأرقامها. أي فجوة تانية
    // (مايغريشن اتطبق بره الريبو من غير ما يتسجل) بتفشل — لأن الريبو ساعتها مابيبنيش القاعدة.
    const declared = new Set<number>();
    const baseline = readFileSync(join(root, "supabase/migrations/BASELINE.md"), "utf8");
    for (const match of baseline.matchAll(/`(\d{4})`[–-]`(\d{4})`/g)) {
      for (let n = Number(match[1]); n <= Number(match[2]); n += 1) declared.add(n);
    }
    for (let n = 1; n <= highest; n += 1) {
      if (numbers.includes(n)) continue;
      expect(declared.has(n), `مايغريشن ${n} ناقص ومش معلن في BASELINE.md`).toBe(true);
    }
    // والفجوة المعلنة لازم يكون معاها الملف البديل اللي بيغطيها — إعلان من غير بديل مش حل.
    if (declared.size > 0) {
      const replacement = baseline.match(/`(\d{4}_[^`]+\.sql)`/);
      expect(replacement, "BASELINE.md بيعلن فجوة من غير ما يعلن ملف الـbaseline").not.toBeNull();
      expect(readdirSync(join(root, "supabase/migrations"))).toContain(replacement![1]);
    }
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it("gives every migration a non-empty body", () => {
    for (const name of readdirSync(join(root, "supabase/migrations")).filter((entry) => entry.endsWith(".sql"))) {
      const sql = readFileSync(join(root, "supabase/migrations", name), "utf8");
      expect(sql.trim().length, name).toBeGreaterThan(0);
    }
  });
});

describe("the smoke list points at things that exist", () => {
  it("every GET path has a page, and every API path has a route", () => {
    const script = readFileSync(join(root, "scripts/smoke-routes.mjs"), "utf8");
    const pairs = [...script.matchAll(/\["(GET|POST)", "([^"]+)"\]/g)].map((match) => ({ method: match[1]!, path: match[2]! }));
    expect(pairs.length).toBeGreaterThan(10);
    for (const { method, path } of pairs) {
      if (method === "GET" && !path.startsWith("/api/")) {
        const file = join(root, "app", path === "/" ? "" : path.slice(1), "page.tsx");
        expect(existsSync(file), `no page for ${path}`).toBe(true);
      } else {
        const base = path.replace(/^\/api\//, "");
        const file = join(root, "app/api", base, "route.ts");
        expect(existsSync(file), `no route for ${path}`).toBe(true);
      }
    }
  });
});

describe("the chain is whole", () => {
  it("every stage in the order has a written order of its own", () => {
    for (const stage of STAGE_ORDER) {
      expect(Object.keys(STAGE_CONTRACT), `no contract for ${stage}`).toContain(stage);
    }
  });

  it("has no duplicate stage in the order", () => {
    expect(new Set(STAGE_ORDER).size).toBe(STAGE_ORDER.length);
  });
});

describe("the protected folders stay protected", () => {
  // The three folders another agent owns. Nothing outside them may import studio internals, and the
  // landing library is only for the landing screens and routes — a new feature that reaches into them
  // is how two agents end up editing the same file.
  // `app/s/` is the storefront: the same kind of page as `app/l/`, rendered on the server from a
  // published page. It reads the landing libs on the server, and its one client component imports
  // nothing from them — the test below holds that line.
  const landingAllowed = (file: string) => /^(app\/landing|app\/api\/landing|app\/l|app\/s)\//.test(file) || /^(lib|components)\/landing\//.test(file) || file.startsWith("app/studio/");

  it("the storefront pages stay on the server", () => {
    // The exemption above is only safe while these files are server components: a "use client" at the
    // top would ship the service-key reader to the browser.
    for (const file of ["app/s/[slug]/page.tsx", "app/s/[slug]/p/[id]/page.tsx"]) {
      expect(readFileSync(join(root, file), "utf8")).not.toContain('"use client"');
    }
  });

  it("a stylesheet in the app is imported by something", () => {
    // `app/s/[slug]/store-theme.css` sat in the repo for hours while nothing imported it: every rule
    // in it — the sticky bar's spacing, the price's nowrap, the bidi fix — was a promise the page
    // never received, and the file looked like the fix. A stylesheet nobody imports is dead code that
    // reads as live code, which is worse than no file at all.
    // `walk` only returns source files, so the stylesheets are collected by their own pass.
    const sheetsIn = (dir: string, found: string[] = []): string[] => {
      for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) {
          if (["node_modules", ".next", ".open-next", ".git"].includes(entry.name)) continue;
          sheetsIn(path, found);
        } else if (entry.name.endsWith(".css")) found.push(path);
      }
      return found;
    };
    const sheets = sheetsIn("app").concat(sheetsIn("components"));
    const sources = walk("app").concat(walk("components"));
    const text = sources.map((file) => readFileSync(join(root, file), "utf8")).join("\n");
    const unimported = sheets.filter((file) => !text.includes(file.split("/").pop() as string) && !text.includes(`/${file}`));
    expect(unimported).toEqual([]);
  });

  it("nothing outside the studio folder imports studio code", () => {
    const offenders: string[] = [];
    for (const file of walk("app").concat(walk("lib"), walk("components"))) {
      if (file.startsWith("app/studio/")) continue;
      // This file names the path on purpose; it is the guard, not a caller.
      if (file.endsWith(".test.ts")) continue;
      if (readFileSync(join(root, file), "utf8").includes("@/app/studio")) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it("a client file never reaches the service-key reader or the page builder", () => {
    // The rule is about what a browser downloads, not about which folder a file lives in. Every file
    // that carries "use client" is walked through its whole import graph; if that graph reaches
    // `lib/landing/public-reader` (a module that reads with the service key) or the page builder, the
    // bundle carries a secret or a renderer the browser must not have.
    //
    // A server file may use the library: the editor, `app/sitemap.ts` and the storefront's own server
    // components all do, on purpose. What used to be checked here was the folder, so a server file
    // doing its job looked like a leak while a client file three imports away was invisible.
    // The secret is in `public-reader` (it reads with the service key). The renderer is a big module
    // but it carries no credential, and the editor — a client screen — owns it on purpose. So the
    // browser rule is about the key, not about the folder.
    const FORBIDDEN = new Set(["lib/landing/public-reader.ts"]);
    const specifiers = (file: string): string[] => {
      const source = readFileSync(join(root, file), "utf8");
      return [...source.matchAll(/from\s+"([^"]+)"|import\s+"([^"]+)"/g)].map((match) => match[1] ?? match[2] ?? "").filter(Boolean);
    };
    const resolveSpec = (from: string, spec: string): string | null => {
      const base = spec.startsWith("@/") ? spec.slice(2) : spec.startsWith(".") ? join(dirname(from), spec) : null;
      if (!base) return null;
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
        const full = join(root, candidate);
        // A folder is not a module: reading it throws and takes the whole guard down with it.
        if (existsSync(full) && statSync(full).isFile()) return candidate;
      }
      return null;
    };
    // «use server» حد حقيقي في الباندل: الملف اللي في أوله السطر ده بيتحوّل لمرجع RPC، وجسمه
    // ماينزلش للمتصفح. الـguard بيمشي على اللي بيتنزّل فعلًا، فالمرور بيقف عنده — وإلا كان بيبلّغ عن
    // سيرفر أكشن سليم كأنه تسريب، واللي بيقرا الإنذار بيتعلّم يتجاهله.
    const isServerBoundary = (file: string): boolean => /^["']use server["']/.test(readFileSync(join(root, file), "utf8").trimStart());
    const graph = (start: string): Set<string> => {
      const seen = new Set<string>();
      const stack = [start];
      while (stack.length) {
        const file = stack.pop() as string;
        if (seen.has(file)) continue;
        seen.add(file);
        if (file !== start && isServerBoundary(file)) continue;
        for (const spec of specifiers(file)) {
          const next = resolveSpec(file, spec);
          if (next) stack.push(next);
        }
      }
      return seen;
    };
    const offenders: string[] = [];
    let clients = 0;
    for (const file of walk("app").concat(walk("components"))) {
      if (!/^["']use client["']/.test(readFileSync(join(root, file), "utf8").trimStart())) continue;
      clients += 1;
      for (const module of graph(file)) {
        if (FORBIDDEN.has(module)) offenders.push(`${file} (client) → ${module}`);
      }
    }
    console.log(`[bundle] ${clients} ملف client · ${FORBIDDEN.size} ملف ممنوع على المتصفح · ${offenders.length} مخالفة`);
    expect(offenders).toEqual([]);
  });

  it("the page builder itself never reaches the service key", () => {
    // The other half of the rule: importing the renderer into a client file is safe only while the
    // renderer cannot pull the key in behind it. If this ever breaks, every editor screen ships the
    // service key, and the check above would still pass because it looks at the editor, not at this.
    const source = readFileSync(join(root, "lib/landing/render-options.ts"), "utf8");
    const imports = [...source.matchAll(/from\s+"([^"]+)"/g)].map((match) => match[1] ?? "");
    expect(imports.filter((spec) => /public-reader|supabase/i.test(spec))).toEqual([]);
  });
});

describe("every table the code touches exists in a migration", () => {
  // A query against a table nobody created fails at runtime, in production, on the one screen that
  // matters. The migration folder is the list of tables; the code is the list of tables used.
  // `product_costs` بتوصل من وكيل القاعدة (0257) وملفها لسه مش في الريبو. مضافة هنا **مؤقتًا** لحد ما
  // الميغريشن تتحط في `supabase/migrations` — وبعدها تتشال من السطر ده، وإلا الحارس بيفقد قيمته.
  const allowed = new Set(["auth.users", "product_costs"]);

  function tablesCreated(): Set<string> {
    const created = new Set<string>();
    for (const name of readdirSync(join(root, "supabase/migrations")).filter((entry) => entry.endsWith(".sql"))) {
      const sql = readFileSync(join(root, "supabase/migrations", name), "utf8");
      for (const match of sql.matchAll(/create table (?:if not exists )?(?:public\.)?([a-z_][a-z0-9_]*)/gi)) {
        created.add(match[1]!.toLowerCase());
      }
      // A view is a relation the code queries the same way it queries a table, so a `.from("v")` on a
      // view created in a migration is just as real as one on a table.
      for (const match of sql.matchAll(/create (?:or replace )?(?:materialized )?view (?:public\.)?([a-z_][a-z0-9_]*)/gi)) {
        created.add(match[1]!.toLowerCase());
      }
    }
    return created;
  }

  it("names a real table in every .from() call", () => {
    const created = tablesCreated();
    const missing = new Map<string, string>();
    for (const file of walk("app").concat(walk("lib"))) {
      if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) continue;
      const source = readFileSync(join(root, file), "utf8");
      for (const match of source.matchAll(/\.from\("([a-z_][a-z0-9_]*)"\)/g)) {
        const table = match[1]!.toLowerCase();
        if (allowed.has(table)) continue;
        if (!created.has(table)) missing.set(table, file);
      }
    }
    expect([...missing.entries()].map(([table, file]) => `${table} (${file})`)).toEqual([]);
  });

  it("finds tables in the migrations, so the check is not vacuous", () => {
    expect(tablesCreated().size).toBeGreaterThan(20);
  });
});

describe("every screen file is a screen", () => {
  it("a page.tsx has a default export", () => {
    const pages = walk("app").filter((file) => file.endsWith("page.tsx"));
    expect(pages.length).toBeGreaterThan(10);
    for (const page of pages) {
      const source = readFileSync(join(root, page), "utf8");
      expect(/export\s+default\s/.test(source), `no default export in ${page}`).toBe(true);
    }
  });

  it("a route.ts exports at least one method", () => {
    const routes = walk("app").filter((file) => file.endsWith("route.ts"));
    for (const route of routes) {
      const source = readFileSync(join(root, route), "utf8");
      expect(/export\s+(async\s+)?function\s+(GET|POST|PATCH|PUT|DELETE)/.test(source), `no method in ${route}`).toBe(true);
    }
  });
});
