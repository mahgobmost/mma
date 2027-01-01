// «حصل إيه؟» — كل إجراء بيدوس عليه المستخدم لازم يسمع نتيجة، حتى لو النتيجة «مفيش تغيير».
//
// العيلة اللي اتقفلت واحدة واحدة: تعديل الدور · التحصيل على غير متسلّم · الإجراءات الجماعية · ديالوج
// الحالة · زرار «−» في السلة. كلهم شكل واحد: زرار مفعّل، الدوسة بتعدّي، والشاشة ساكتة — فالمستخدم
// بيدوس تاني، أو يفتكر إن الشغل اتعمل وهو ماحصلش.
//
// القاعدة هنا مكان واحد: نتيجة الإجراء بتتحوّل لجملة، والجملة دي هي اللي بتتعرض.
export type ChangeOutcome = {
  /** true = الصف اتغيّر · false = صفر تغيير · null = مش عارفين (الرد مافيهوش عدد). */
  changed: boolean | null;
  /** اللي المفروض يتغيّر، بالعربي: «حالة الأوردر» · «المبلغ المحصّل» · «دور العضو». */
  what: string;
};

/** الجملة اللي بتتعرض بعد الإجراء. مفيش حالة بترجع `null` — السكوت هو العيب. */
export function changeReport(outcome: ChangeOutcome): string {
  const what = String(outcome.what ?? "").trim() || "الحاجة دي";
  if (outcome.changed === true) return `اتغيّر: ${what}.`;
  if (outcome.changed === false) {
    return `ماحصلش أي تغيير على ${what} — الحاجة زي ما هي. جرّب تاني، ولو فضلت زي ما هي اقرا الصفحة من جديد.`;
  }
  return `مش عارفين إذا كان ${what} اتغيّر — اقرا الصفحة من جديد قبل ما تعتمد على اللي شوفته.`;
}

/** من رد السيرفر: `changed` عدد صفوف لو رجّعه، وإلا `null` (مش صفر). */
export function changedFrom(reply: { changed?: number | boolean | null; ok?: boolean } | null | undefined): boolean | null {
  if (!reply) return null;
  const value = reply.changed;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value > 0;
  return null;
}
