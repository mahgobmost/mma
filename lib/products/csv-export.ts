// تصدير المنتجات كـCSV — بنفس أعمدة الاستيراد، عشان الملف اللي بيطلع من هنا يرجع يدخل من هناك.
//
// القاعدة اللي الملف ده بيحرسها: **التصدير والاستيراد يتكلموا نفس اللغة**. عمود باسم مختلف أو رقم مكتوب
// بـ«ج.م» جوه خانة السعر بيخلّي الملف اللي التاجر عدّله بعينه يترفض عند الرجوع — وده أسوأ من مفيش تصدير.
//
// - الترميز: UTF-8 مع BOM، عشان Excel على ويندوز يقرا العربي بدل رموز.
// - الأرقام: لاتينية، بلا فواصل آلاف، بلا رمز عملة (العملة ليها عمودها).
// - الخانة اللي فيها فاصلة أو علامة تنصيص أو سطر جديد بتتحاط بين علامتي تنصيص، والعلامة نفسها بتتضاعف.

export type ExportProduct = {
  name: string | null;
  price: number | null;
  sale_price: number | null;
  currency: string | null;
  stock: number | null;
  collection: string | null;
  description: string | null;
  image_url: string | null;
  sku: string | null;
};

/** نفس أسماء أعمدة الاستيراد بالحرف — التصدير بيقراها الاستيراد من غير خريطة. */
export const EXPORT_COLUMNS = ["name", "price", "sale_price", "currency", "stock", "collection", "description", "image", "sku"] as const;

const numberText = (value: number | null | undefined): string =>
  typeof value === "number" && Number.isFinite(value) ? String(value) : "";

/** خانة CSV: الفاصلة والتنصيص والسطر الجديد بيحتاجوا تنصيص، والتنصيص نفسه بيتضاعف. */
export function csvCell(value: string | null | undefined): string {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) || text.trim() !== text ? `"${text.replace(/"/g, '""')}"` : text;
}

export function productRow(product: ExportProduct): string[] {
  return [
    csvCell(product.name),
    csvCell(numberText(product.price)),
    csvCell(numberText(product.sale_price)),
    csvCell(product.currency),
    csvCell(numberText(product.stock)),
    csvCell(product.collection),
    csvCell(product.description),
    csvCell(product.image_url),
    csvCell(product.sku),
  ];
}

/** الملف كامل: BOM + سطر العنوان + صف لكل منتج، بأسطر CRLF زي ما Excel بيكتب. */
export function productsCsv(products: ExportProduct[]): string {
  const lines = [EXPORT_COLUMNS.join(","), ...products.map((product) => productRow(product).join(","))];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
