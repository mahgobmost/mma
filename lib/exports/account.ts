// خطة تصدير الحساب: كل جدول بيمس بيانات صاحبه، وسقفه، وشكل الحصيلة.
//
// التصدير القديم كان بياخد المساحات والمنتجات والأوردرات بس. «نزّل بياناتي» اللي بيسيب بنود الأوردر
// والعملاء والمرتجعات والبراند برين بره الملف هو تصدير ناقص بيتقرا كأنه كامل — وناقص في حق الوصول
// (GDPR art. 15) اللي الشاشة بتوعد بيه.
//
// السقف لكل جدول صريح، والحصيلة بتقول لكل قسم: كام صف اتقرا، والسقف كام، وهل اتقصّ. مفيش قسم بيتقصّ
// في السكوت.
export type ExportSection = {
  /** اسم القسم في الملف. */
  key: string;
  /** الجدول في القاعدة. */
  table: string;
  /** العمود اللي بيتفلتر عليه بالمساحة؛ `null` للجداول اللي RLS بيحصرها بالمستخدم نفسه. */
  workspaceColumn: string | null;
  /** جدول بلا عمود مساحة: بيتفلتر بمفتاح أبوه اللي اتقرا في قسم قبله. */
  parentKey?: string;
  cap: number;
  /** ليه القسم موجود في التصدير — سطر واحد بيتقرا. */
  why: string;
};

export const EXPORT_SECTIONS: ExportSection[] = [
  { key: "workspaces", table: "workspaces", workspaceColumn: null, cap: 200, why: "المساحات اللي إنت عضو فيها" },
  { key: "products", table: "store_products", workspaceColumn: "workspace_id", cap: 5000, why: "الكتالوج بأسعاره" },
  { key: "variants", table: "store_variants", workspaceColumn: "workspace_id", cap: 5000, why: "المقاسات والألوان ومخزونها" },
  { key: "orders", table: "landing_orders", workspaceColumn: "workspace_id", cap: 5000, why: "الأوردرات ببيانات العميل اللي إنت محتاجها للشحن" },
  { key: "order_lines", table: "landing_order_items", workspaceColumn: "workspace_id", cap: 20000, why: "بنود كل أوردر — من غيرها الأوردر مش مفهوم" },
  { key: "returns", table: "store_returns", workspaceColumn: "workspace_id", cap: 5000, why: "المرتجعات والمبالغ المرتجعة" },
  // `store_return_items` مالهاش عمود `workspace_id` — الفلتر عليها بيرجع 42703 والقسم بيفشل فالتصدير
  // كله بيقع (500 على كل حساب). القسم بيتقرا عن طريق أبوه: `return_id` في المرتجعات اللي اتقرت قبله.
  { key: "return_items", table: "store_return_items", workspaceColumn: null, parentKey: "return_id", cap: 10000, why: "بنود المرتجع" },
  { key: "coupons", table: "coupons", workspaceColumn: "workspace_id", cap: 2000, why: "الكوبونات اللي عملتها" },
  { key: "reviews", table: "store_reviews", workspaceColumn: "workspace_id", cap: 5000, why: "تقييمات العملاء (بياناتهم)" },
  { key: "carts", table: "store_carts", workspaceColumn: "workspace_id", cap: 5000, why: "سلال الزوار — بيانات زوار متجرك" },
  { key: "brand_brain", table: "brand_brain_fields", workspaceColumn: "workspace_id", cap: 5000, why: "البراند برين: حقائقك وافتراضاتك" },
  { key: "landing_pages", table: "landing_pages", workspaceColumn: "workspace_id", cap: 2000, why: "الصفحات اللي بنيتها" },
  { key: "team", table: "memberships", workspaceColumn: null, cap: 200, why: "فريقك (RLS بيحصرها بعضوياتك)" },
  { key: "audit", table: "audit_log", workspaceColumn: "workspace_id", cap: 5000, why: "سجل التغييرات على بياناتك" },
];

export type SectionResult = { key: string; table: string; why: string; rows: number; cap: number; capped: boolean; error: string | null };

/** حصيلة قسم واحد. `capped` بتتحسب من السقف، مش من عدد الصفوف اللي وصل. */
export function sectionResult(section: ExportSection, rows: number, error: string | null = null): SectionResult {
  return {
    key: section.key,
    table: section.table,
    why: section.why,
    rows,
    cap: section.cap,
    capped: error === null && rows >= section.cap,
    error,
  };
}

/** حصيلة كل الأقسام: كام قسم عدّى، وكام اتقصّ، وكام فشل. */
export function summariseSections(results: SectionResult[]): { sections: number; capped: string[]; failed: string[] } {
  return {
    sections: results.length,
    capped: results.filter((row) => row.capped).map((row) => row.key),
    failed: results.filter((row) => row.error !== null).map((row) => row.key),
  };
}
