// «مفيش بيانات» و«مش من حقك» حاجتين مختلفتين، والشاشة لازم تعرف تقول أنهي واحدة.
//
// العطل المقيس (لفة التجارب): المشاهد على مساحة فيها ٤٠ عميل و٦٥ أوردر قرا «مفيش عملاء لسه» و«مفيش طلبات
// سابقة» — صفر كدب على بيانات موجودة. القاعدة اللي الملف ده بيحرسها: الصفر مابيتقالش إلا لما نكون عارفين
// إن اللي بيقرا **عضو** والمساحة فعلًا فاضية. مش عضو، أو مقدرناش نقرا دوره، أو القراية فشلت = «مش من حقك»
// أو «مش عارفين» — مش صفر.
import type { RoleStatus, TeamRole } from "@/lib/auth/role";

export type EmptyKind = "none" | "empty" | "forbidden" | "unknown";

export type EmptyAnswer = { kind: EmptyKind; text: string | null };

/**
 * @param status حالة الدور زي ما `useTeamRole` بيرجّعها. `no_rows` = مفيش عضوية على المساحة دي.
 * @param count الصفوف اللي الشاشة قريتها فعلًا.
 * @param noun اسم الحاجة بلغة الشاشة: «عملاء» · «أوردرات».
 */
export function emptyAnswer(input: { status: RoleStatus; role?: TeamRole; count: number; noun: string }): EmptyAnswer {
  const { status, count, noun } = input;
  if (count > 0) return { kind: "none", text: null };
  if (status === "loading") return { kind: "unknown", text: "بنتأكد من صلاحيتك على المتجر ده…" };
  // مفيش عضوية، أو مقدرناش نقرا الدور: الصفر هنا مش إجابة، هو حجب.
  if (status === "no_rows" || status === "no_session" || status === "no_workspace" || status === "error") {
    return { kind: "forbidden", text: `مش من حقك تشوف ${noun} المتجر ده — اطلب من مالكه يضيفك بعضوية.` };
  }
  return { kind: "empty", text: `مفيش ${noun} لسه.` };
}
