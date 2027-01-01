// اللي بيتأكد قبل ما الأوردر يتبعت من صفحة المنتج.
//
// القرار هنا، والرسم في `buy-form.tsx`: الحقل الناقص بيترجع باسمه وبجملته، عشان الفورم يعرضها **عنده**
// (مع `aria-invalid`) ويروح للحقل، مش سطر واحد في آخر الفورم العميل مايشوفهوش. القياس من برّه كان: الخانة
// فاضية، الزرار مفعّل، والضغط مابيعملش حاجة ظاهرة.
export type BuyField = "name" | "phone" | "governorate" | "address";

export type BuyRefusal = { field: BuyField; text: string } | null;

export const BUY_REFUSALS: Record<BuyField, string> = {
  name: "اكتب الاسم.",
  phone: "اكتب رقم موبايل صح (١١ رقم يبدأ بـ01).",
  governorate: "اختار المحافظة — الشحن بيتحدد بيها.",
  address: "اكتب العنوان.",
};

export function buyFormCheck(input: {
  name: string;
  phone: string;
  phoneOk: boolean;
  governorate: string;
  address: string;
}): BuyRefusal {
  if (!input.name.trim()) return { field: "name", text: BUY_REFUSALS.name };
  if (!input.phone.trim() || !input.phoneOk) return { field: "phone", text: BUY_REFUSALS.phone };
  if (!input.governorate.trim()) return { field: "governorate", text: BUY_REFUSALS.governorate };
  if (!input.address.trim()) return { field: "address", text: BUY_REFUSALS.address };
  return null;
}
