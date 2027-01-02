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
  "app/api/competitors/route.ts",
  "app/api/runs/route.ts",
  "app/api/schedules/tick/route.ts",
];
// `app/api/runs` loops over the plan's stages and calls the model inside the loop. That loop is the product:
// a chain is stage 1 then stage 2. It is bounded by the approved plan (twelve stages), not by a catalogue that
// can grow behind it — which is the failure this ratchet exists for. A stage-per-request design is the next
// step if the free Worker's subrequest ceiling bites; until then the bound is stated here, not discovered.

/** Routes that read a whole collection with every column in one answer. The free Worker's CPU limit
 * kills these before they do any work: 36 landing pages came back as 1.79 MB and answered 503.
 * This list may only shrink too — the fix is ids first, then the window's rows. */
const KNOWN_BULK: string[] = [
  // These two stopped looping (so they left KNOWN) but they still read a whole collection with every
  // column in one answer, which is the other half of the same problem on the free Worker.
  "app/api/campaign/route.ts",
  "app/api/jobs/tick/route.ts",
  "app/api/landing/templates/route.ts",
  // The run's brain read: six columns, and the ceiling is the field catalogue itself (96 rows) — not a
  // collection a merchant can grow. It cannot be narrowed without dropping a column a stage needs.
  "app/api/runs/route.ts",
  // كشف شركة الشحن بيقرا أوردرات نافذة زمنية كاملة عشان يحسب عمولة كل أوردر على حدة. القراية متقسّمة
  // صفحات (`range`) مش نداء واحد، لكن الأعمدة كلها محتاجة (الحالة والتحصيل والشحن والمحافظة) — تقليصها
  // بيسقّط صف من الحساب. الحد هنا هو نافذة المستخدم، مش حجم الكتالوج.
  "app/api/reports/carrier/route.ts",
  // كتالوج السلة العام: ٢٠٠ صف كحد أقصى، ستة أعمدة عرض (اسم/سعرين/صورة/حالة مخزون) — مفيش عمود إداري
  // واحد. تقليصها بيسقّط منتج من السلة، والنافذة (٢٠٠) هي السقف، مش حجم الكتالوج.
  "app/api/store/catalog/route.ts",
  // طلبات تغيير السعر: صف لكل منتج غيّر سعره في المساحة، والحد هو عدد المنتجات اللي التاجر عدّلها — مش
  // كتالوج بيتقري بالكامل في كل طلب. الأعمدة كلها محتاجة عشان الطلب يبان بمنتجُه وسعره القديم والجديد.
  "app/api/pricing/price-changes/route.ts",
  // سجل تسليمات endpoint واحد: مربوط بـ`endpoint_id` وبسقف ١٠٠ صف، والأعمدة كلها محتاجة عشان الجدول
  // يبان (الحالة · المحاولات · الكود · آخر خطأ · المواعيد). مش كتالوج بيتقري كله في كل طلب.
  "app/api/webhooks/[id]/deliveries/route.ts",
  // شاشة التنبيهات: الجدول محكوم بعدد مفاتيح التنبيهات (عشرات، مش كتالوج بيكبر)، والقراءة محدودة
  // ١٠٠ صف للمفتوح و٥٠ للمقفول. الأعمدة كلها بتتعرض على الشاشة — تقليصها بيسقّط عمود من صف واحد بس.
  "app/api/ops/alerts/route.ts",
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
    // The body of the loop, not the next thirty lines. Counting a fixed window flagged
    // `reports/reconciliation`: its `for (const order of orders)` only does arithmetic, and the next
    // database read (a different statement, after the loop) fell inside the window. A loop body is
    // the lines indented deeper than the `for` until the indentation comes back.
    const bodyOf = (index: number): string[] => {
      const indent = (lines[index] ?? "").search(/\S/);
      if (indent < 0) return [];
      const body: string[] = [];
      for (let i = index + 1; i < lines.length; i += 1) {
        const line = lines[i] ?? "";
        if (line.trim() === "") {
          body.push(line);
          continue;
        }
        const deeper = line.search(/\S/);
        if (deeper <= indent) break;
        body.push(line);
      }
      return body;
    };
    const loops = lines.some((line, index) => {
      if (!/for \(const .* of /.test(line)) return false;
      return bodyOf(index).some((inner) => NETWORK.some((call) => inner.includes(call)));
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
