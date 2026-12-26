// A route that loops over a query and calls the database or the network inside the loop is one bad
// catalogue away from the free Worker's 50-subrequest ceiling: it dies partway and answers "ok".
// That is how a price sync reported "stale" for four runs while the write never landed.
//
// The list below is a ratchet. Every entry is a route that still loops without a window; fixing one
// means deleting its line, and a new route that loops over a query fails this test on the day it is
// written instead of a week later in production.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** A call that leaves the Worker: Supabase, a store page, a model, storage, a webhook. */
const NETWORK = [
  "await sb",
  "await admin",
  "await fetch",
  "await read",
  "await provider",
  "await search",
  "await store",
  "await notify",
  "await sign",
  "await call(",
  "await write",
  "await put",
  "await rpc",
];

const KNOWN: string[] = [
  "app/api/ai/check/route.ts",
  "app/api/brain/generate/route.ts",
  "app/api/campaign/route.ts",
  "app/api/chain/route.ts",
  "app/api/competitors/route.ts",
  "app/api/copy/route.ts",
  "app/api/jobs/tick/route.ts",
  "app/api/landing/preview/route.ts",
  "app/api/landing/product/route.ts",
  "app/api/library/load/route.ts",
  "app/api/run/route.ts",
  "app/api/schedules/tick/route.ts",
];

/** Routes that read a whole collection with every column in one answer. The free Worker's CPU limit
 * kills these before they do any work: 36 landing pages came back as 1.79 MB and answered 503.
 * This list may only shrink too — the fix is ids first, then the window's rows. */
const KNOWN_BULK: string[] = [
  "app/api/campaign/route.ts",
  "app/api/chain/route.ts",
  "app/api/copy/route.ts",
  "app/api/jobs/tick/route.ts",
  "app/api/landing/templates/route.ts",
  "app/api/layers/route.ts",
];

function bulkReaders(): string[] {
  const out: string[] = [];
  for (const path of routeFiles(join(ROOT, "app", "api"))) {
    const text = readFileSync(path, "utf8");
    if (text.includes('.in("id"')) continue;
    const lines = text.split("\n");
    const wide = lines.some((line, index) => {
      const select = line.match(/\.select\("([^"]*)"/);
      const columns = select?.[1] ?? "";
      if (!columns.includes(",")) return false;
      return lines.slice(index, index + 5).some((inner) => {
        const limit = inner.match(/\.limit\((\d+)\)/);
        const size = limit?.[1] ?? "";
        return size !== "" && Number(size) >= 50;
      });
    });
    if (wide) out.push(path.slice(ROOT.length));
  }
  return out.sort();
}

function routeFiles(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) routeFiles(path, found);
    else if (name === "route.ts") found.push(path);
  }
  return found;
}

/** Routes that loop over something and call out from inside the loop without a window. */
function offenders(): string[] {
  const out: string[] = [];
  for (const path of routeFiles(join(ROOT, "app", "api"))) {
    const text = readFileSync(path, "utf8");
    // A route that walks windows is allowed to loop: the loop is the window, not the catalogue.
    if (text.includes("batchWindow")) continue;
    const lines = text.split("\n");
    const loops = lines.some((line, index) => {
      if (!/for \(const .* of /.test(line)) return false;
      return lines.slice(index, index + 30).some((inner) => NETWORK.some((call) => inner.includes(call)));
    });
    if (loops) out.push(path.slice(ROOT.length));
  }
  return out.sort();
}

describe("no route loops over a catalogue without a window", () => {
  it("matches the known list exactly, so the list can only shrink", () => {
    expect(offenders()).toEqual([...KNOWN].sort());
  });

  it("no route reads a whole collection with every column in one answer", () => {
    expect(bulkReaders()).toEqual([...KNOWN_BULK].sort());
  });

  it("the price sync walks windows instead of the whole catalogue", () => {
    const sync = readFileSync(join(ROOT, "app", "api", "products", "sync", "route.ts"), "utf8");
    expect(sync).toContain("batchWindow");
    expect(sync).toContain("nextOffset");
  });
});
