// «الزرار بيقول إيه، وبيقبل ضغط ولا لأ» — في دالة واحدة، عشان شاشة الخطة وشاشة التقرير مايختلفوش.
//
// العطل: `/plan` كانت بتقول «ابدأ التشغيل» وفيه تشغيلة شغالة على نفس المشروع، فالضغطة التانية بتعمل
// تشغيلة تانية أو تترفض برسالة مالهاش معنى. الزرار دلوقتي بيقرا الحالة الحية من السيرفر.
export type LiveRun = { runId: string; done: number; planned: number; stageNo: number } | null;
export type PausedRun = { done: number; stoppedAtStage: number } | null;

export type RunButton = {
  /** اللي مكتوب على الزرار. */
  text: string;
  /** الزرار مقفول؟ */
  disabled: boolean;
  /** ليه مقفول — بيتعرض جنبه، ومش سايبه بلا سبب. */
  why?: string;
  /** سطر الحالة تحت الزرار، لما فيه حاجة تستاهل تتقال. */
  status?: string;
};

export function runButtonState(input: { live: LiveRun; paused: PausedRun; busy: boolean; label: string }): RunButton {
  const { live, paused, busy, label } = input;
  if (live) {
    const of = live.planned ? ` من ${live.planned}` : "";
    return {
      text: `شغال — المرحلة ${live.stageNo}${of}`,
      disabled: true,
      why: "فيه تشغيلة شغالة على المشروع ده — استنى لما تخلص",
      status: `التشغيل شغال دلوقتي — خلّص ${live.done}${of} مرحلة. الزرار مقفول لحد ما يخلص.`,
    };
  }
  if (busy) return { text: "بيشغّل…", disabled: true };
  if (paused) return { text: `استئناف من المرحلة ${paused.stoppedAtStage}`, disabled: false };
  return { text: label, disabled: false };
}
