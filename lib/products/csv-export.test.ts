// التصدير والاستيراد نفس اللغة: الملف اللي بيطلع من التصدير بيتقرا بالاستيراد من غير تعديل.
import { describe, expect, it } from "vitest";
import { EXPORT_COLUMNS, csvCell, productRow, productsCsv } from "./csv-export";
import { planImport } from "./csv-import";

const product = {
  name: "زيت جوز الهند البكر 500 مل",
  price: 185,
  sale_price: null,
  currency: "EGP",
  stock: 12,
  collection: "العناية بالبشرة",
  description: "زيت بكر، بارد العصر.",
  image_url: null,
  sku: "QA-PRD-001",
};

describe("خانة CSV", () => {
  it("الفاصلة وعلامة التنصيص والسطر الجديد بيتحاطوا بين تنصيص", () => {
    expect(csvCell("زيت, بكر")).toBe('"زيت, بكر"');
    expect(csvCell('مقاس "كبير"')).toBe('"مقاس ""كبير"""');
    expect(csvCell("سطر\nتاني")).toBe('"سطر\nتاني"');
  });

  it("النص العادي بيفضل زي ما هو، والفاضي فاضي", () => {
    expect(csvCell("زيت")).toBe("زيت");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });
});

describe("ملف المنتجات", () => {
  it("بيبدأ بـBOM وينتهي بسطر جديد، وبأسطر CRLF", () => {
    const csv = productsCsv([product]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
    expect(csv).toContain("\r\n");
  });

  it("السعر والكمية أرقام لاتينية بلا فواصل ولا عملة", () => {
    const row = productRow(product);
    expect(row[1]).toBe("185");
    expect(row[4]).toBe("12");
    expect(row[2]).toBe("");
    expect(row[3]).toBe("EGP");
  });

  it("الملف اللي بيطلع من التصدير بيتقرا بالاستيراد من غير أي تعديل", () => {
    // رحلة كاملة: تصدير → بايتات → استيراد. لو الأعمدة أو الأرقام اختلفت، الصف بيترفض هنا.
    const bytes = new TextEncoder().encode(productsCsv([product]));
    const plan = planImport({ bytes });
    expect(plan.problems).toEqual([]);
    expect(plan.missingColumns).toEqual([]);
    expect(plan.ignoredColumns).toEqual([]);
    expect(plan.accepted).toHaveLength(1);
    expect(plan.rejected).toHaveLength(0);
    const [roundTripped] = plan.accepted;
    expect(roundTripped?.name).toBe(product.name);
    expect(roundTripped?.price).toBe(185);
    expect(roundTripped?.stock).toBe(12);
    expect(roundTripped?.sku).toBe("QA-PRD-001");
  });

  it("كل عمود في التصدير معروف للاستيراد", () => {
    expect(EXPORT_COLUMNS).toContain("image");
    expect(EXPORT_COLUMNS).toEqual(["name", "price", "sale_price", "currency", "stock", "collection", "description", "image", "sku"]);
  });
});
