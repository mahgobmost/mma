// صفحة المنتج فيها زرارين جنب بعض: «أضف إلى السلة» أسود، و«شراء الآن» أحمر.
//
// المرجع (`vontx.com`) بيحط الفعلين جانب بعض: واحد بيحفظ المنتج في السلة للي بيتفرج، وواحد بياخد
// اللي مستعجل على بيانات التوصيل على طول. المتجر عندنا كان زرار واحد عريض بيعمل الاتنين بنص نص،
// واللي عايز يشتري فورًا كان لازم يضيف للسلة الأول ويروح للسلة ويكمّل — تلات خطوات لطلب واحد.
//
// الشراء عند الاستلام مش محتاج سلة: «شراء الآن» بينقل العميل على فورم التوصيل اللي في نفس الصفحة،
// ومابيضيفش حاجة في السلة. ومنتج ليه خيارات لازم يتختار الأول — فورم من غير خيار بيروح للسيرفر
// ويرفضه، فالزرار بيلف العميل على الخيارات بدل ما يضيّع الأوردر.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const buy = readFileSync(join(process.cwd(), "components/store/add-to-cart.tsx"), "utf8");

/** جسم الزرار: من سطره لآخر `</button>` بتاعه. */
function buttonWith(marker: string): string {
  const at = buy.indexOf(marker);
  if (at < 0) return "";
  const start = buy.lastIndexOf("<button", at);
  const end = buy.indexOf("</button>", at);
  return buy.slice(start, end);
}

const addButton = buttonWith("data-add-to-cart");
const nowButton = buttonWith("data-buy-now");

describe("زرارين صفحة المنتج", () => {
  it("الاتنين موجودين، وجنب بعض", () => {
    expect(addButton).toContain("أضف إلى السلة");
    expect(nowButton).toContain("شراء الآن");
    // صف واحد بعمودين متساويين — مش زرار فوق زرار.
    expect(buy).toContain('display: "grid", gridTemplateColumns: "1fr 1fr"');
  });

  it("«أضف إلى السلة» بحبر المتجر، و«شراء الآن» بأكسنت المتجر", () => {
    // الألوان من الثيم مش هيكس مثبّت: الكومبوننت ده مشترك بين كل المتاجر، ومتجر أكسنت بتاعه أخضر
    // لازم يطلعله زر أخضر — الهيكس الأحمر المتثبّت كان بيبوّظ لون المتجر.
    expect(addButton).toContain("var(--st-ink, ${theme.ink})");
    expect(addButton).toContain("theme.accentInk");
    expect(nowButton).toContain("var(--st-product-buy-bg, ${theme.accent})");
    expect(nowButton).toContain("theme.accentInk");
    // مش نفس التوكن: الفعلين لازم يتفرّقوا بالعين قبل ما يتقروا.
    expect(addButton).not.toContain("--st-product-buy-bg");
    expect(nowButton).not.toContain("--st-ink");
    // ومفيش هيكس في ستايل أي زرار.
    for (const button of [addButton, nowButton]) {
      expect(button).not.toMatch(/background:\s*"#[0-9A-Fa-f]{3,6}"/);
    }
  });

  it("«شراء الآن» بيروح على بيانات التوصيل، وبيلف على الخيارات لو مفيش خيار متختار", () => {
    expect(nowButton).toContain("onClick={buyNow}");
    expect(buy).toContain('jumpTo("[data-buy-name]", true)');
    expect(buy).toContain('jumpTo("[data-variant-option]")');
    // الفورم هو اللي بياخد الفوكس، عشان العميل يكتب اسمه على طول.
    expect(buy).toMatch(/const buyNow = \(\) => \{[\s\S]*?\[data-buy-name\][\s\S]*?\};/);
  });

  it("«شراء الآن» مابيضيفش للسلة", () => {
    // لو ضاف، العميل هيبقى عنده أوردر وسلة فيها نفس المنتج.
    const now = /const buyNow = \(\) => \{[\s\S]*?\n  \};/.exec(buy)?.[0] ?? "";
    expect(now).not.toContain("add()");
    expect(now).not.toContain("saveCart");
  });

  it("الزرارين ٥٦px وكبار بما يكفي للدوس", () => {
    for (const button of [addButton, nowButton]) {
      expect(button).toContain("minHeight: 56");
      expect(button).not.toMatch(/height: 4[0-3]/);
    }
  });

  it("مفيش زرار جوه لينك", () => {
    // اللي بيحصل في المتصفح لما يبقى فيه <a><button>: الدوس بيفتح الصفحة بدل ما يضيف.
    expect(buy).not.toMatch(/<a[^>]*>[\s\S]{0,200}<button/);
  });

  it("السعر مش مكتوب على الزرار — السعر ليه مكانه في كارت السعر", () => {
    expect(addButton).not.toContain("egp(");
    expect(nowButton).not.toContain("egp(");
  });
});
