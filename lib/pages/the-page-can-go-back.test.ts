// الحفظ في المحرر كان نهائي: مفيش أي طريق للرجوع، والحفظ اللي بيمسح سطر أو بيكسر قسم مكنش بيتصلح إلا
// بإعادة كتابة الصفحة. النسخ موجودة أصلًا في `landing_page_versions` (trigger بيسجّل الجسم القديم)،
// فالحارس بيثبت إن القراية بتجيب آخر نسخة، والرجوع بيكتب الجسم والعنوان بس، وبيقول الساعة، وبيعرف
// يفرّق بين «الصف اتغير» و«RLS رفضت بصفر صفوف».
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { clockOf, latestVersion, restoreVersion, sameBody } from "./versions";

type Call = { table: string; columns?: string; eq?: [string, string]; order?: [string, boolean]; limit?: number; update?: Record<string, unknown> };

function reader(rows: unknown[], error: { message: string } | null = null) {
  const calls: Call[] = [];
  return {
    calls,
    from(table: string) {
      return {
        select(columns: string) {
          const call: Call = { table, columns };
          calls.push(call);
          const chain = {
            eq(column: string, value: string) {
              call.eq = [column, value];
              return chain;
            },
            order(column: string, options: { ascending: boolean }) {
              call.order = [column, options.ascending];
              return chain;
            },
            limit(n: number) {
              call.limit = n;
              return chain;
            },
            then(resolve: (v: unknown) => unknown) {
              return Promise.resolve({ data: rows, error }).then(resolve);
            },
          };
          return chain;
        },
      };
    },
  };
}

/** عميل بيرد بالشكل اللي الدالة في القاعدة بترجّعه. */
function rpc(answer: unknown, error: { message: string } | null = null) {
  const seen: { name?: string; args?: Record<string, unknown> } = {};
  return {
    seen,
    async rpc(name: string, args: Record<string, unknown>) {
      seen.name = name;
      seen.args = args;
      return { data: answer, error };
    },
  };
}

const VERSION = {
  id: "v1",
  body: { html: "<h1>قديمة</h1>" },
  headline: "عنوان قديم",
  written_by: "user-1",
  written_at: "2027-01-01T00:20:00Z",
  source: "update",
};

describe("رجّع اللي قبلها", () => {
  it("بيقرا آخر نسخة للصفحة، الأحدث الأول وواحدة بس", async () => {
    const sb = reader([VERSION]);
    const out = await latestVersion(sb as never, "page-1");
    expect(out.version?.id).toBe("v1");
    expect(sb.calls[0]).toMatchObject({ table: "landing_page_versions", eq: ["page_id", "page-1"], order: ["written_at", false], limit: 1 });
  });

  it("نسخة من غير جسم مش نسخة", async () => {
    const out = await latestVersion(reader([{ ...VERSION, body: null }]) as never, "page-1");
    expect(out.version).toBeNull();
  });

  it("الرجوع بينادي دالة القاعدة، مش بيكتب الجسم بنفسه", async () => {
    const sb = rpc({ ok: true, page_id: "page-1", version_id: "v1", written_at: VERSION.written_at, slug_freed: false });
    const out = await restoreVersion(sb as never, "page-1", "v1");
    expect(out.ok).toBe(true);
    expect(sb.seen.name).toBe("restore_landing_page");
    expect(sb.seen.args).toEqual({ p_page: "page-1", p_version: "v1" });
    expect(out.message).toBe(`رجعت لنسخة ${clockOf(VERSION.written_at)}`);
  });

  it("الرابط المتاخد مابيفشّلش الرجوع: بيقول للمستخدم يختار رابط جديد", async () => {
    const sb = rpc({ ok: true, written_at: VERSION.written_at, slug_freed: true });
    const out = await restoreVersion(sb as never, "page-1", "v1");
    expect(out.ok).toBe(true);
    expect(out.slugFreed).toBe(true);
    expect(out.message).toContain("رابطها القديم بقى مستخدم");
    expect(out.message).toContain("اختار رابط جديد قبل النشر");
  });

  it("رفض من القاعدة بيقول سببه، ومفيش «تم» كاذبة", async () => {
    const refused = await restoreVersion(rpc({ ok: false, message: "مش من حقك تعدّل الصفحة دي" }) as never, "page-1", "v1");
    expect(refused.ok).toBe(false);
    expect(refused.message).toContain("مش من حقك");
    const failed = await restoreVersion(rpc(null, { message: "network" }) as never, "page-1", "v1");
    expect(failed.ok).toBe(false);
    expect(failed.message).toContain("الرجوع مامشيش");
  });

  it("الدالة اللي لسه ماتعملتش على الحي بتتقال بالاسم، مش كخطأ قاعدة خام", async () => {
    const out = await restoreVersion(rpc(null, { message: "Could not find the function public.restore_landing_page" }) as never, "page-1", "v1");
    expect(out.ok).toBe(false);
    expect(out.message).toContain("restore_landing_page");
    expect(out.message).toContain("لسه ماتطبقش");
  });
});

// «رجعت لنسخة ٠٤:٠٧ — تم» والصفحة زي ما هي: الدالة على الحي بترجّع `ok: true` والصف ما بيتغيّرش.
// الرد مش دليل، فالشاشة بتقرا الصفحة بعد النداء وتقارنها بالنسخة.
describe("الرجوع بيتأكد من الصفحة", () => {
  it("مقارنة الجسم مستقرة على ترتيب المفاتيح", () => {
    expect(sameBody({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })).toBe(true);
    expect(sameBody({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameBody(null, { a: 1 })).toBe(false);
  });

  it("والمحرر بيقارن بعد النداء، ومابيقولش «تم» قبل المقارنة", () => {
    const page = readFileSync(join(process.cwd(), "app/pages/edit/page.tsx"), "utf8");
    const at = page.indexOf("await restoreVersion(");
    const after = page.slice(at, at + 1200);
    expect(after).toContain('from("landing_pages").select("body")');
    expect(after).toContain("sameBody(stored, version.body)");
    expect(after).toContain("الرجوع مامشيش");
  });
});

// `0280` بترجّع `changed`: لو النسخة مطابقة للصفحة، الكتابة بتحصل بنفس القيمة. الشاشة لازم تقول
// «مفيش حاجة ترجع» بدل «تم».
describe("changed من الدالة", () => {
  it("false = مفيش حاجة ترجع", async () => {
    const sb = { rpc: () => Promise.resolve({ data: { ok: true, changed: false, written_at: "2027-01-01T02:08:43Z" }, error: null }) };
    const out = await restoreVersion(sb as never, "p1", "v1");
    expect(out.ok).toBe(false);
    expect(out.message).toContain("مفيش حاجة ترجع");
  });

  it("true = رجوع فعلي", async () => {
    const sb = { rpc: () => Promise.resolve({ data: { ok: true, changed: true, written_at: "2027-01-01T02:08:43Z" }, error: null }) };
    const out = await restoreVersion(sb as never, "p1", "v1");
    expect(out.ok).toBe(true);
  });
});

// حدث رجوع واحد = إعلان واحد. السطر اللي فوق بيعرض الجملة من غير ما يعلنها (البانر العائم هو اللي بيعلن)،
// والزرار اللي كان مكتوب عليه «تم» بقى «إغلاق» عشان مايتقراش كجزء من الرسالة.
describe("إعلان واحد", () => {
  it("جملة الرجوع مش بتتعلن من مكانين", () => {
    const page = readFileSync(join(process.cwd(), "app/pages/edit/page.tsx"), "utf8");
    // `aria-hidden` على النص جوه المنطقة مابيمنعش الإعلان في كل القارئات: الجملة بقت في منطقة واحدة
    // (البانر العائم)، وسطر الحفظ مابيعرضهاش خالص.
    expect(page).not.toContain('aria-hidden={versionNote ? "true" : undefined}');
    expect(page).not.toContain("versionNote ?? saveNote");
    const banner = page.slice(page.indexOf("{versionNote ? ("));
    expect(banner.slice(0, 1800)).toContain('aria-label="إغلاق"');
  });
});
