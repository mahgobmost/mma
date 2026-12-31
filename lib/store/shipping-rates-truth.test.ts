// شاشة الشحن كانت بتكدب: «27 شحن مجاني» و«0 بسعر» على متجر مفيهوش ولا سعر مسجّل.
//
// الشاشة كانت بترجع لنسخة الأسعار اللي جوه جسم الصفحة لما جدول `shipping_rates` يبقى فاضي. النسخة دي
// مرآة بتتكتب من نفس الشاشة، والكاشير بيحسب من الجدول — فالتاجر شاف «مجاني» في 27 محافظة، والمتجر بيرفض
// كل أوردر بـ«مش بنوصّل لـالقاهرة». الفاضي معناه «مفيش سعر»، مش «مجاني».
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/shipping/page.tsx"), "utf8");

describe("أسعار الشحن على الشاشة", () => {
  it("مفيش رجوع لنسخة الصفحة لما الجدول يبقى فاضي", () => {
    expect(page).not.toContain("options?.shipping ?? {}) as Record<string, number>");
    expect(page).toContain("setRatesRecorded(Object.keys(shipping).length > 0)");
  });

  it("«مجاني» مابيتقالش قبل ما يبقى فيه سعر مسجّل", () => {
    // العدّاد بقى بيفرّق تلات حالات: متسعّر · مش بنوصّل · مجاني. اللي كان بيقول «شحن مجاني» على
    // المحافظة الفاضية هو نفس العيب اللي الشاشة دي بتحرسه.
    expect(page).toContain("} متسعّر<");
    expect(page).toContain("} مش بنوصّل<");
    // The empty shop is now said first and in red, and the counters render even at zero.
    expect(page).toContain("priced.length === 0");
    expect(page).toContain("مفيش محافظة بسعر شحن");
    // The sentence says what an empty box means, because that is the difference that costs money.
    expect(page).toContain("سيب فاضي اللي مش بتوصّللها");
  });

  it("الحفظ بيروح على الجدول والمرآة الاتنين (الراوت)، مش على المرآة بس", () => {
    expect(page).toContain('fetch("/api/store/shipping"');
    expect(page).toContain("rates: shipping");
  });
});
