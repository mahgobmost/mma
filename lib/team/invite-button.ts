// زرار «اعملي دعوة»: مقفول ولا لأ، وليه — في دالة واحدة.
//
// العطل: السبب كان بيظهر **بعد المحاولة**، والزرار المقفول مابيتضغطش، فالمستخدم كان بيشوف زرار ميّت
// ومفيش أي كلمة تقول ليه. القاعدة: الزرار المقفول بيقول سببه **ثابت** على الشاشة، والتحقق الأحمر
// (بعد المحاولة) حاجة تانية.
export type InviteButton = {
  disabled: boolean;
  /** السبب الثابت اللي بيتعرض جنب الزرار طول ما هو مقفول. */
  why: string;
  /** التحقق الأحمر بعد المحاولة — مش نفس السبب الثابت. */
  error: string;
};

const EMAIL_WHY = "اكتب إيميل عشان الزرار يبعت الدعوة.";

export function inviteButtonState(input: {
  email: string;
  busy: boolean;
  roleLoading: boolean;
  canManage: boolean;
  roleWhy: string;
  attempted: boolean;
}): InviteButton {
  const empty = input.email.trim() === "";
  const why = empty
    ? EMAIL_WHY
    : input.roleLoading
      ? "بنتأكد من صلاحيتك الأول…"
      : !input.canManage
        ? input.roleWhy
        : "";
  return {
    disabled: input.busy || input.roleLoading || empty || !input.canManage,
    why,
    error: input.attempted && empty ? EMAIL_WHY : "",
  };
}
