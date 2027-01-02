// «السلال المتروكة» كانت بتقول صفر والسلال موجودة.
//
// الجذر: السلة بتتكتب في المتصفح، والخبر بيوصل للسيرفر من مكان واحد بس — لما العميل يغيّر كمية في
// شاشة السلة أو يكتب رقمه. اللي بيضيف من صفحة المنتج أو من الرف ويقفل المتصفح **ماكانش بيتسجل
// أبدًا**، وشاشة السلال تفضل صفر. في متجر COD ده فلوس ضايعة.
//
// الحارس بيثبت إن كل مكان بيكتب السلة في المتصفح بيبلّغ المتجر كمان — يعني مسار إضافة جديد مايقدرش
// يبقى صامت.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const files: string[] = [];
function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) files.push(full);
  }
}
["app", "components", "lib"].forEach((dir) => walk(join(root, dir)));

const read = (path: string) => readFileSync(path.startsWith("/") ? path : join(root, path), "utf8");

describe("السلة اللي بتبان للتاجر", () => {
  it("كل ملف بيكتب سلة المتصفح بيبلّغ السيرفر في نفس المكان", () => {
    // الكاتب هو اللي بيكتب **مفتاح السلة** (`mma-cart:<slug>`). المطابقة على شكل النداء لوحدها كانت
    // بتلمّ «شوفت قبل كده» كمان، وهو مفتاح تاني مابيبلّغش السيرفر ومش المفروض يبلّغ.
    const writers = files.filter((file) => {
      const source = read(file);
      return /localStorage\.setItem\(\s*key,\s*JSON\.stringify\(next\)/.test(source) && /mma-cart:\$\{slug\}/.test(source);
    });
    expect(writers.length).toBeGreaterThanOrEqual(3);
    for (const file of writers) {
      const source = read(file);
      expect(source, `${file} بيكتب السلة ومايبلّغش`).toContain("saveCart(");
    }
  });

  it("وشاشة السلة بتبلّغ بمجرد ما تفتح، مش بس لما الكمية تتغيّر", () => {
    const cart = read("components/store/cart-client.tsx");
    // الشرط القديم كان `!phone` — يعني سلة من غير رقم ماكانتش بتتبعت.
    expect(cart).not.toContain("if (!ready || !phone) return;");
    expect(cart).toContain("if (!ready || lines.length === 0) return;");
  });

  it("والصفحة اللي بتقرا السلال بتستبعد اللي مالهاش بنود بس", () => {
    const page = read("app/carts/page.tsx");
    expect(page).toContain('filter((cart) => (cart.lines ?? []).length > 0)');
    // ومفيش فلتر افتراضي على الرقم: سلة من غير رقم لسه سلة.
    expect(page).toContain('const only = params.get("only") ?? "";');
  });

  it("والرف بيبلّغ كمان، مش صفحة المنتج بس", () => {
    expect(read("components/store/quick-add.tsx")).toContain("saveCart(slug, next);");
    expect(read("components/store/add-to-cart.tsx")).toContain("saveCart(slug, next);");
  });
});
