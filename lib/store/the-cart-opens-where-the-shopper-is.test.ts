// الحارس: سلة الدرج بتعرض وتعدّل، ومابتصدّقش سعر من المتصفح.
//
// السلة بتحمل ids وكميات بس (`lib/store/cart.ts`)، فالأسعار بتيجي من `/api/store/catalog` والجمع بـ
// `priceCart` نفسه. سعر معدّل في `localStorage` مايغيّرش الإجمالي — والسيرفر لسه بيحسب النهائي عند الأوردر.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stockState } from "@/lib/store/catalog";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("كتالوج الدرج", () => {
  const route = read("app/api/store/catalog/route.ts");

  it("بيرجّع منتجات نشطة بس، بلا تكلفة ولا كمية دقيقة", () => {
    expect(route).toContain('.eq("active", true)');
    expect(route).toContain("deleted_at");
    // الأعمدة اللي بتتنقل، مش نص التعليق: التعليق بيقول «مفيش cost» فبيوقع الفحص الساذج.
    for (const columns of [...route.matchAll(/\.select\(\s*"([^"]+)"/g)].map((match) => match[1])) {
      expect(columns).not.toContain("cost");
      expect(columns).not.toContain("margin");
    }
    expect(route).not.toContain("stock_state: row.stock");
  });

  it("حد معدل ٦٠/دقيقة وكاش دقيقة", () => {
    expect(route).toContain("limit: 60");
    expect(route).toContain("s-maxage=60");
    expect(route).toContain("take(buckets.get(ip)");
  });

  it("بيرجّع حد الشحن المجاني والعرض من إعدادات المتجر، مش أرقام مكتوبة", () => {
    expect(route).toContain("shippingRules(page.body?.options?.shippingRules)");
    expect(route).toContain("free_over: rules.freeOver ?? null");
    expect(route).toContain("options?.offer");
  });

  it("حالات المخزون تلاتة، مش رقم", () => {
    expect(stockState(0)).toBe("sold_out");
    expect(stockState(3)).toBe("low");
    expect(stockState(40)).toBe("in");
    expect(stockState(null)).toBe("in");
  });
});

describe("الدرج", () => {
  const drawer = read("components/store/cart-drawer.tsx");

  it("بيقرا الكميات من المتصفح والأسعار من الكتالوج، ويجمع بـpriceCart", () => {
    expect(drawer).toContain("normalizeCart(JSON.parse(localStorage.getItem(`mma-cart:${slug}`)");
    expect(drawer).toContain("/api/store/catalog?slug=");
    expect(drawer).toContain("priceCart(lines,");
  });

  it("مفيش سعر مقروء من التخزين", () => {
    // أي `price` في الدرج لازم ييجي من الكتالوج (`unitPrice`)، مش من السطر المحفوظ.
    expect(drawer).not.toMatch(/line\.(price|unit)/);
  });

  it("a11y: مودال + فوكس محبوس + Esc + كليك برّه", () => {
    expect(drawer).toContain('role="dialog"');
    expect(drawer).toContain('aria-modal="true"');
    expect(drawer).toContain('event.key === "Escape"');
    expect(drawer).toContain('event.key !== "Tab"');
    expect(drawer).toContain("onClick={() => setOpen(false)}");
  });

  it("من الشمال زي المرجع، ٣٩٠ أول، وأزرار ٤٤px", () => {
    // قرار صاحب النظام بعد قياس المرجع: درج السلة من **الشمال** عرض ٣٤٠px (`#CartDrawer` = left:0)،
    // وقائمة الموبايل من اليمين. الحارس بيثبت الاتجاهين مع بعض عشان مايتبدلوش تاني.
    expect(drawer).toContain("left: 0");
    expect(drawer).toContain('width: "min(100vw, 340px)"');
    const menu = read("components/store/menu-drawer.tsx");
    expect(menu).toMatch(/\.st-menu-panel\{[^}]*right:0/);
    expect((drawer.match(/width: 44, height: 44/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it("شريط الشحن المجاني بيقول «فاضل N» ومابيوعدش بشحن مجاني قبل وقته", () => {
    expect(drawer).toContain("freeOver - total");
    expect(drawer).toContain('role="progressbar"');
    expect(drawer).toContain('"شحنك مجاني ✓"');
    // مفيش رقم ثابت للحد في الكود.
    expect(drawer).not.toMatch(/freeOver = \d/);
  });

  it("بيتقفل الحركة للي طالب حركة أقل", () => {
    expect(drawer).toContain("prefers-reduced-motion: reduce");
  });

  it("بيفتح على «أضف للسلة» ومن أيقونة الشنطة", () => {
    expect(read("components/store/quick-add.tsx")).toContain("mma-open-cart");
    expect(read("components/store/add-to-cart.tsx")).toContain("mma-open-cart");
    expect(read("components/store/header-client.tsx")).toContain("OPEN_CART_EVENT");
    expect(read("components/store/header-client.tsx")).toContain("<CartDrawer");
  });
});
