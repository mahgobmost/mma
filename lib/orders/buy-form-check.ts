// اللي بيتأكد قبل ما الأوردر يتبعت من صفحة المنتج.
//
// القرار هنا، والرسم في `buy-form.tsx`: الحقل الناقص بيترجع باسمه وبجملته، عشان الفورم يعرضها **عنده**
// (مع `aria-invalid`) ويروح للحقل، مش سطر واحد في آخر الفورم العميل مايشوفهوش. القياس من برّه كان: الخانة
// فاضية، الزرار مفعّل، والضغط مابيعملش حاجة ظاهرة.
export type BuyField = "name" | "phone" | "governorate" | "address";

/** الشروط جزء من البوابة، وجملتها هنا عشان الفورم يقولها بنفس الشكل. */
export const TERMS_REFUSAL = "علّم على الشروط والأحكام عشان تكمّل.";

export type BuyRefusal = { field: BuyField; text: string } | null;

export const BUY_REFUSALS: Record<BuyField, string> = {
  name: "اكتب الاسم (حرفين على الأقل).",
  phone: "اكتب رقم موبايل صح (11 رقم يبدأ بـ01).",
  governorate: "اختار المحافظة — الشحن بيتحدد بيها.",
  address: "اكتب العنوان بالتفصيل (10 حروف على الأقل) — الشارع ورقم العمارة.",
};

/**
 * عنوان حقيقي ولا لا.
 *
 * العيب المقيس: اسم + موبايل صح + محافظة والعنوان فاضي (أو «شارع 1») كانوا بيفعّلوا زرار الشراء،
 * والأوردر بيتسجل بعنوان وهمي — يعني رجوع COD وخسارة شحن على المتجر. التحقق هنا مرة واحدة، والراوتين
 * (الشاشة والسيرفر) بيقروا منه.
 */
export function addressIsReal(raw: string): boolean {
  const text = String(raw ?? "").trim();
  // أقل من ١٠ حروف مش عنوان (شارع + رقم على الأقل).
  if (text.length < 10) return false;
  // أرقام ورموز بس — مفيش اسم شارع.
  if (!/[\p{L}]/u.test(text)) return false;
  // حرف واحد مكرر («اااااااااااا» أو «1111111111»).
  if (/^(.)\1+$/u.test(text.replace(/\s/g, ""))) return false;
  return true;
}

export function buyFormCheck(input: {
  name: string;
  phone: string;
  phoneOk: boolean;
  governorate: string;
  address: string;
}): BuyRefusal {
  // اسم من حرف واحد مش اسم — الرقم اللي في الجملة هو اللي بيتحقق منه فعلاً.
  if (input.name.trim().length < 2) return { field: "name", text: BUY_REFUSALS.name };
  if (!input.phone.trim() || !input.phoneOk) return { field: "phone", text: BUY_REFUSALS.phone };
  if (!input.governorate.trim()) return { field: "governorate", text: BUY_REFUSALS.governorate };
  if (!addressIsReal(input.address)) return { field: "address", text: BUY_REFUSALS.address };
  return null;
}
