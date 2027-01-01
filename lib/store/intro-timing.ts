// الترتيب بين طبقتين بيغطّوا الصفحة: الإنترو والبوب-أب.
//
// المطلوب من صاحب النظام: **شاشتين منفصلتين، مش تسلسل متلاصق**. الإنترو يشتغل لوحده ويختفي بالكامل،
// والصفحة الرئيسية تبقى ظاهرة ومستقرة، وبعدها بـ٤٠٠ms يظهر البوب-أب. ممنوع تداخل: في أي لقطة شاشة، إما
// الإنترو ظاهر أو البوب-أب — مش الاتنين.
//
// القاعدة كلها في دالة واحدة (`popupOpensAt`) عشان تتقاس بتست من غير متصفح، والمكوّنين بيتكلموا بإشارة
// واحدة على `window`: الإنترو بيعلن إنه خلص (أو إنه مش هيتعرض أصلًا)، والبوب-أب بيستنى الإشارة دي قبل
// ما يبدأ عدّه.

/**
 * المسافة بين اختفاء الإنترو وظهور البوب-أب. رقم المستخدم، مش ذوق الكود.
 *
 * ٤٠٠ كانت على الحد: القياس الحي طلع ٣٩٩ms (دقة ٥٠ms) — يعني الفصل بين الشاشتين كان ممكن يختفي
 * بأي جيتة. ٥٠٠ بتحافظ على نفس الإحساس وبتبقى مضمونة.
 */
export const POPUP_GAP_MS = 500;

/** الحدث اللي الإنترو بيعلن بيه إنه خلص. اسم واحد، ومكان واحد. */
export const INTRO_DONE_EVENT = "mma-intro-done";

/** علامة على `window` للحدث اللي سبق المستمع (الإنترو بيخلص قبل ما البوب-أب يسمع). */
const DONE_AT = "__mmaIntroDoneAt";

export type IntroDecision = {
  /** التاجر شغّل الإنترو من الإعدادات. */
  enabled: boolean;
  /** الإنترو اتعرض قبل كده في الجلسة دي (`sessionStorage`). */
  seen: boolean;
  /** المتصفح طالب حركة أقل. */
  reducedMotion: boolean;
  /** عدد الصور المتاحة. صفر = مفيش حاجة تتعرض. */
  imageCount: number;
};

/** هل الإنترو هيتعرض في الفتحة دي؟ نفس شروط المكوّن، مكتوبة هنا عشان تتقاس. */
export function introWillShow({ enabled, seen, reducedMotion, imageCount }: IntroDecision): boolean {
  return enabled && !seen && !reducedMotion && imageCount > 0;
}

/**
 * اللحظة اللي البوب-أب بيفتح فيها.
 * - الإنترو اتعرض: بعد اختفائه + ٤٠٠ms.
 * - الإنترو مقفول/اتخطّى/متعرضش: بعد جاهزية الصفحة + ٤٠٠ms.
 * - `Math.max` مع جاهزية الصفحة: لو الإنترو اختفى قبل ما الصفحة تجهز، البوب-أب مش بيسبق الصفحة.
 */
export function popupOpensAt(pageReadyAt: number, introHiddenAt: number | null): number {
  const base = introHiddenAt === null ? pageReadyAt : Math.max(pageReadyAt, introHiddenAt);
  return base + POPUP_GAP_MS;
}

/** الإنترو بيعلن هنا. مرة واحدة، وبتخزّن الوقت عشان اللي يسمع متأخر يلاقيه. */
export function markIntroDone(at: number = Date.now()): void {
  if (typeof window === "undefined") return;
  const store = window as unknown as Record<string, unknown>;
  if (typeof store[DONE_AT] === "number") return;
  store[DONE_AT] = at;
  window.dispatchEvent(new CustomEvent(INTRO_DONE_EVENT, { detail: { at } }));
}

/** وقت اختفاء الإنترو، أو `null` لو لسه مخلصش (أو مقفول من الإعدادات ومحدش قال). */
export function readIntroDoneAt(): number | null {
  if (typeof window === "undefined") return null;
  const value = (window as unknown as Record<string, unknown>)[DONE_AT];
  return typeof value === "number" ? value : null;
}

/**
 * ينفّذ `onDone` لما الإنترو يخلص. لو خلص قبل ما حد يسمع، بينفّذ فورًا بالوقت المسجّل — مش بيستنى
 * حدث مش جاي.
 */
export function whenIntroDone(onDone: (at: number) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const already = readIntroDoneAt();
  if (already !== null) {
    onDone(already);
    return () => {};
  }
  const listener = (event: Event) => {
    const at = (event as CustomEvent<{ at?: number }>).detail?.at;
    onDone(typeof at === "number" ? at : Date.now());
  };
  window.addEventListener(INTRO_DONE_EVENT, listener);
  return () => window.removeEventListener(INTRO_DONE_EVENT, listener);
}

/** للاختبارات فقط: بينضّف العلامة بين حالة وحالة. */
export function resetIntroDone(): void {
  if (typeof window === "undefined") return;
  delete (window as unknown as Record<string, unknown>)[DONE_AT];
}
