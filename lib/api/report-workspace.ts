// أي مساحة بيعدّها تقرير.
//
// الراوتس كانت بتصدّق `?workspace=` زي ما بييجي: معرّف مساحة الحساب مش عضو فيها كان بيتبدل في السكوت
// بمساحة تانية، والرد لسه بيقول `source: "requested"` — يعني الشاشة بتقول «المساحة اللي طلبتها» وهي
// بتعرض أرقام مساحة تالتة. ده تسريب بين مساحتين، ومش رقم غلط.
//
// القاعدة هنا واحدة لكل راوت تقارير:
//   • مساحة مطلوبة من الريكوست → تتحقق من عضويات المتصل. مش من مساحاته = 403 برسالة، **مفيش fallback**.
//   • مفيش مساحة مطلوبة → المساحة الافتراضية (الأقدم)، والرد بيقول `source: "default"`.
//   • `source` بيقول `requested` بس لما اللي رجع هو نفسه اللي اتطلب.
import type { Membership } from "./workspace-choice";

export type ReportWorkspace =
  | { ok: true; id: string; source: "requested" | "default" }
  | { ok: false; status: number; code: string; message: string };

export function resolveReportWorkspace(input: {
  asked: string | null | undefined;
  memberships: Membership[];
  /** المساحة الافتراضية لما مفيش مساحة مطلوبة — الأقدم اللي الحساب عضو فيها. */
  fallbackId: string | null;
}): ReportWorkspace {
  const asked = String(input.asked ?? "").trim();
  if (!asked) {
    if (!input.fallbackId) {
      return { ok: false, status: 400, code: "no_workspace", message: "مفيش مساحة عمل على الحساب ده، فمفيش أوردرات تتقرا." };
    }
    return { ok: true, id: input.fallbackId, source: "default" };
  }
  // القراية مش كتابة: `resolveWorkspace` بيرفض المشاهد لأنه بيحكم على صلاحية تعديل، والتقرير بيتقرا.
  // الحكم هنا: المساحة لازم تكون **من مساحات المتصل**، بأي دور — ومش من مساحاته = 403.
  const mine = input.memberships.find((row) => row.workspaceId === asked);
  if (!mine) {
    return {
      ok: false,
      status: 403,
      code: "workspace_forbidden",
      message: "المساحة اللي طلبتها مش من مساحاتك — التقرير بيعدّ مساحة واحدة بس، ومساحتك مش هي.",
    };
  }
  return { ok: true, id: mine.workspaceId, source: "requested" };
}
