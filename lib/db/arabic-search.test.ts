import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// حارس البحث العربي كاختبار، مش كتعليق.
//
// العيب اللي اتقفل: البحث في الشاشات كان `ilike '%كلمة%'` على الاسم بس، فالوصف ماكانش بيتقرا، والترتيب
// كان أبجدي، و«الهديه» ماكانتش بتلاقي «بالهدية». اللي فتح الباب للبحث الجديد هو tsvector وفهرس GIN —
// وأي تعديل بعد كده ممكن يشيل شرط المساحة من غير ما حد ياخد باله، لأن الدالة بتفضل شغالة وبتـرجّع
// نتايج (نتايج مساحة تانية).
//
// الاختبار ده بيقرا الملف اللي بيتنفّذ فعلًا (الميجريشن والشاشتين)، مش نسخة من الكود في مكان تاني.
const root = process.cwd();
const SQL = readFileSync(join(root, "supabase/migrations/0383_arabic_search_fts.sql"), "utf8");

const body = (name: string): string => {
  const pattern = new RegExp(`create\\s+or\\s+replace\\s+function\\s+public\\.${name}\\s*\\(`, "i");
  const match = pattern.exec(SQL);
  expect(match, `${name} مش موجودة في الميجريشن`).not.toBeNull();
  const start = SQL.indexOf("$$", match!.index);
  const end = SQL.indexOf("$$", start + 2);
  expect(start, `${name}: مفيش جسم دالة`).toBeGreaterThan(-1);
  return SQL.slice(start, end).toLowerCase();
};

const SEARCHES = ["store_search_products", "store_search_orders", "store_search_customers"];

describe("الفهارس", () => {
  it("فهرس GIN على المنتجات والأوردرات", () => {
    expect(SQL).toMatch(/create index if not exists store_products_search_ar_idx\s+on public\.store_products using gin/i);
    expect(SQL).toMatch(/create index if not exists landing_orders_search_ar_idx\s+on public\.landing_orders using gin/i);
  });

  it("المتجه مبني بالقاموس العربي وبالاسم والوصف", () => {
    const products = body("product_search_vector");
    expect(products).toContain("to_tsvector('arabic'");
    expect(products).toContain("p_name");
    expect(products).toContain("p_description");
    // الصيغة البسيطة هي اللي بتخلّي «ساع» تلاقي «ساعة» والتليفون يتلاقى ببادئته — قاموس العربية
    // بيجذّر الكلمة، والبادئة على كلمة مجذّرة مش بادئة.
    expect(products).toContain("to_tsvector('simple'");
    const orders = body("order_search_vector");
    expect(orders).toContain("to_tsvector('arabic'");
    expect(orders).toContain("p_phone");
    expect(orders).toContain("p_order_no");
  });

  it("التطبيع بيوحّد الهمزات والتاء المربوطة ويشيل التشكيل", () => {
    const norm = body("arabic_norm");
    expect(norm).toContain("\\u064b-\\u0652");
    expect(norm).toContain("\\u0640");
    expect(norm).toContain("أإآٱىةؤئ");
  });
});

describe("كل بحث مقيّد بمساحة واحدة", () => {
  for (const name of SEARCHES) {
    it(`${name}: شرط المساحة + العضوية + invoker`, () => {
      const sql = body(name);
      expect(sql, `${name}: مفيش شرط على المساحة`).toContain("workspace_id = p_workspace_id");
      expect(sql, `${name}: مفيش تحقق من العضوية`).toContain("is_workspace_member(p_workspace_id)");
      // `security invoker` مكتوبة في ترويسة الدالة نفسها (قبل الجسم)، فالـRLS بيتطبّق على الجداول.
      const head = SQL.slice(SQL.toLowerCase().indexOf(`function public.${name}`), SQL.indexOf("$$", SQL.toLowerCase().indexOf(`function public.${name}`))).toLowerCase();
      expect(head, `${name}: لازم security invoker مش definer`).toContain("security invoker");
      expect(head, `${name}: definer بتتخطى الـRLS`).not.toContain("security definer");
    });
  }

  it("anon مالوش صلاحية على دوال البحث", () => {
    for (const name of SEARCHES) {
      expect(SQL).toMatch(new RegExp(`revoke all on function public\\.${name}\\(uuid, text, integer\\) from public`, "i"));
    }
    expect(SQL).not.toMatch(/grant execute on function public\.store_search_(products|orders|customers)[^;]*\banon\b/i);
  });

  it("الترتيب بـts_rank مش أبجدي", () => {
    for (const name of SEARCHES) {
      expect(body(name), `${name}: مفيش ts_rank`).toContain("ts_rank(");
    }
    expect(body("store_search_products")).toContain("order by 2 desc");
  });

  it("البحث ببادئة موجود في بناء الاستعلام", () => {
    expect(body("store_search_query")).toContain(":*");
  });
});

describe("الشاشات بتستعمل البحث الجديد فعلًا", () => {
  it("المنتجات بتنادي store_search_products", () => {
    const screen = readFileSync(join(root, "app/products/page.tsx"), "utf8");
    expect(screen).toContain('rpc("store_search_products"');
    // ولو الدالة لسه ماوصلتش، البحث بيرجع للـilike — الشاشة مش بتقع على مايغريشن لسه.
    expect(screen).toContain('ilike("name"');
  });

  it("العملاء بتنادي store_search_customers", () => {
    const screen = readFileSync(join(root, "app/customers/page.tsx"), "utf8");
    expect(screen).toContain('rpc("store_search_customers"');
  });
});
