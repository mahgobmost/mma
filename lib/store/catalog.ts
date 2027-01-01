// كتالوج الدرج: الحقول اللي بتخرج للناس، وحالة المخزون اللي بتتعرض بدل الرقم.
//
// الحالة تلاتة بس — «خلص» · «آخر قطع» · «متاح» — لأن الرقم الدقيق مخزون تاجر مش معلومة عميل، والكارت
// في المتجر بيوري نفس التلاتة. الحساب هنا (مش في الراوت) عشان يتقاس من غير سيرفر.
export type CatalogItem = {
  id: string;
  name: string;
  price: number | null;
  sale_price: number | null;
  displayed_price: number | null;
  image: string | null;
  stock_state: "sold_out" | "low" | "in";
};

export function stockState(stock: number | null | undefined): CatalogItem["stock_state"] {
  if (typeof stock !== "number" || !Number.isFinite(stock)) return "in";
  if (stock <= 0) return "sold_out";
  if (stock <= 5) return "low";
  return "in";
}
