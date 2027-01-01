// تغيير السعر: القرار، واللي بياخده.
//
// السعر هو الرقم اللي كل تقرير في النظام مبني عليه. تغيير واحد بالغلط — صفر زيادة، أو رقم في الخانة
// الغلط — بيغيّر الأرباح والهامش وكل تقرير من غير ما حد ياخد باله، ومحدش بيلاحظه غير بعد أسبوع.
// عشان كده: أي تغيير **أكبر من** الحد المسجّل للمساحة بيقف مستني اعتماد، والاعتماد من حد تاني.
//
// **الافتراض المؤقت:** اللي بيعتمد هو أي مستخدم تاني غير اللي عدّل. صاحب النظام لسه بيقرر إذا كان
// الاعتماد للمالك وحده أو لأي عضو — والقرار ده بيغيّر `canDecide` بس، مش باقي الملف.
//
// الحساب نقّي: الراوت بيقرا الطلب، والشاشة بترسم النتيجة، والاختبارات بتغطي الحدود.

/** الحد بيتقارن بفرق السعر (مطلق): نزول ١٠٠٠ جنيه بنفس خطر طلوع ١٠٠٠. */
export type PriceChangeInput = {
  oldPrice: number | null;
  newPrice: number;
  /** الحد المسجّل للمساحة. Null = مفيش حد، فكل تغيير بيعدّي. */
  threshold: number | null;
  requestedBy: string | null;
  decidedBy?: string | null;
  status?: "pending" | "approved" | "rejected";
};

export type PriceChangeDecision = {
  needsApproval: boolean;
  /**
   * الحد متظبط ولا لأ. `unset` مش «مسموح»: التغيير بينزل لأن مفيش حد، والشاشة بتقول إن الحد مش متظبط
   * عشان اللي بيقرا يعرف إن المراجعة مش شغالة — بدل ما يفتكر إن التغيير عدّى مراجعة.
   */
  thresholdState: "set" | "unset";
  /** الفرق المطلق بين السعرين — الرقم اللي الحد بيتقارن بيه. */
  change: number;
  /** جملة الشاشة: ليه وقف، أو ليه عدّى. */
  reason: string;
};

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * هل التغيير ده محتاج اعتماد؟
 *
 * - منتج جديد (مفيش سعر قديم): مفيش تغيير، فمفيش اعتماد.
 * - نفس السعر: مفيش تغيير.
 * - فرق **أكبر من** الحد: اعتماد. الفرق اللي يساوي الحد بالظبط بيعدّي — الحد مسموح، واللي فوقه لأ.
 * - مفيش حد مسجّل: كل حاجة بتعدّي، والسبب مكتوب عشان ما يبقاش صمت.
 */
export function needsApproval(input: PriceChangeInput): PriceChangeDecision {
  const change = input.oldPrice === null ? 0 : round(Math.abs(input.newPrice - input.oldPrice));
  const thresholdState = input.threshold === null ? ("unset" as const) : ("set" as const);
  if (input.oldPrice === null) {
    return { needsApproval: false, thresholdState, change, reason: "منتج جديد — مفيش سعر قديم يتغيّر" };
  }
  if (change === 0) {
    return { needsApproval: false, thresholdState, change, reason: "السعر زي ما هو" };
  }
  if (input.threshold === null) {
    return {
      needsApproval: false,
      thresholdState,
      change,
      reason: "مفيش حد تغيير متظبط للمساحة — التغيير نزل من غير مراجعة. اضبط الحد لو عايز تغيير كبير يقف لحد تاني.",
    };
  }
  if (change > input.threshold) {
    return {
      needsApproval: true,
      thresholdState,
      change,
      reason: `التغيير ${change} أكبر من الحد المسجّل ${input.threshold} — محتاج اعتماد حد تاني قبل ما ينزل`,
    };
  }
  return { needsApproval: false, thresholdState, change, reason: `التغيير ${change} في حدود ${input.threshold}` };
}

export type DecideProblem = { ok: false; code: string; message: string } | { ok: true };

/**
 * هل المستخدم ده يقدر يعتمد الطلب؟
 *
 * الاعتماد الذاتي مرفوض (مش موافقة لو اللي عدّل هو اللي وافق)، والطلب اللي اتقرر خلاص مايتقررش تاني.
 * واللي بيعدّل لازم يكون معروف: طلب من غير طالب ما ينفعش يتعتمد — مفيش حد تتقارن بيه الموافقة.
 */
export function canDecide(input: PriceChangeInput, decidedBy: string | null): DecideProblem {
  const status = input.status ?? "pending";
  if (status !== "pending") {
    return { ok: false, code: "already_decided", message: status === "approved" ? "الطلب ده اتعتمد خلاص." : "الطلب ده مرفوض خلاص." };
  }
  if (!decidedBy) {
    return { ok: false, code: "no_user", message: "مفيش مستخدم معروف يعتمد الطلب ده." };
  }
  if (!input.requestedBy) {
    return { ok: false, code: "no_requester", message: "الطلب مالوش طالب مسجّل، فمفيش حد تتقارن بيه الموافقة." };
  }
  if (input.requestedBy === decidedBy) {
    return { ok: false, code: "self_approval", message: "اللي عدّل السعر مايعتمدش تعديله — محتاج حد تاني." };
  }
  return { ok: true };
}
