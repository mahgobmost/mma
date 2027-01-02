// سجل الأوردر: الحالة، والوقت، والملاحظة — **ومين عملها**.
//
// الحركة اللي بلا صاحب بتبقى حركة مجهولة: صاحب المتجر بيفتح الأوردر بيلاقي «اتلغى» ومش عارف مين لغاه،
// والشك بيروح للمندوب أو للنظام وهو بريء. العمود بيتكتب وقت الحدث، واللي بيقراه بيلاقي الاسم.
export type ActorUser = { email?: string | null; id?: string } | null | undefined;

/** اسم صاحب الحركة زي ما بيتكتب في الحدث: إيميل الجلسة، أو «النظام» لحركة آلية. */
export function actorLabelOf(user: ActorUser): string {
  const email = String(user?.email ?? "").trim();
  return email || "النظام";
}

/** «بواسطة …» — أو سطر يقول إن الحدث قديم ومكتوب قبل ما العمود ده يتسجل. */
export function actorLine(label: string | null | undefined): string {
  const text = String(label ?? "").trim();
  return text ? `بواسطة ${text}` : "من غير صاحب مسجّل";
}
