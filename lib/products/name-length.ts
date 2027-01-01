// اسم المنتج: ١٢٠ حرف هو اللي بيتخزن، فلازم يتقال قبل وبعد.
//
// العطل المقيس: الاسم بيتقص عند ١٢٠ في السيرفر (`text(input.name, 120)`) من غير كلمة، والخانة بتفضل
// فيها ٥٠٠ حرف. التاجر بيكتب اسم طويل، يشوفه كامل، ويستغرب بعد الحفظ إن النص نقص — أو مابياخدش باله
// أصلًا والاسم في المتجر مقطوع.
export const NAME_MAX = 120;

export type NameLengthState = {
  /** عدد الحروف اللي اتكتبت فعلًا. */
  length: number;
  /** اللي فاضل قبل الحد (بيبقى سالب لو تعدّى). */
  remaining: number;
  over: boolean;
  /** عدّاد بيتعرض جنب الخانة من أول حرف. */
  counter: string;
  /** جملة لو تعدّى الحد — من غيرها العدّاد الأحمر مش كفاية. */
  message: string | null;
};

/** الحروف بتتحسب كـcode points، مش كوحدات UTF-16: الإيموجي حرف واحد مش اتنين. */
export function nameLengthOf(raw: string): number {
  return [...String(raw ?? "")].length;
}

export function nameLengthState(raw: string): NameLengthState {
  const length = nameLengthOf(raw);
  const remaining = NAME_MAX - length;
  return {
    length,
    remaining,
    over: remaining < 0,
    counter: `${length}/${NAME_MAX}`,
    message: remaining < 0 ? `الاسم ${length} حرف — هيتقص لـ${NAME_MAX} حرف لما يتحفظ. قصّره بنفسك عشان تشوف اللي هيظهر في المتجر.` : null,
  };
}

/** اللي بيتحفظ فعلًا، وهل اتقص. */
export function clipName(raw: string): { value: string; clipped: boolean } {
  const chars = [...String(raw ?? "").trim()];
  if (chars.length <= NAME_MAX) return { value: chars.join(""), clipped: false };
  return { value: chars.slice(0, NAME_MAX).join(""), clipped: true };
}
