// الرن اللي وقف على الكوتة بيكمّل من المرحلة اللي وقف عندها — مش من الأول.
//
// الحصة اليومية للمزوّد بتخلص في نص اليوم، والسلسلة ٢٠ مرحلة. رن واقف عند المرحلة ١٣ وبيبدأ من
// الأول تاني معناه إن الـ١٣ اللي خلصوا بيتحرقوا مرة تانية ويمكن مايخلصش أبدًا. فالسؤال هنا واحد:
// إيه أول مرحلة لسه محتاجة تشتغل؟
//
// المراحل اللي خلصت بتحسب بس لو كانت **بادئة** من ترتيب السلسلة: مرحلة اتسجلت «خلصت» في مكان مش
// مكانها (تشغيل قديم بترتيب تاني) مش دليل إن اللي قبلها خلص، والاعتماد عليها بيبني على مخرجات مش
// موجودة.

export type StageMark = { stage_no: number; agent_key: string; status: string };

export type ResumePoint = {
  /** أول مرحلة تشتغل من جديد (٠ = من الأول). */
  startIndex: number;
  /** أرقام المراحل اللي هتتخطى لأنها خلصت. */
  skipped: number[];
};

export function resumePoint(order: string[], stages: StageMark[]): ResumePoint {
  const done = new Map<number, string>();
  for (const stage of stages) {
    if (stage.status === "done") done.set(stage.stage_no, stage.agent_key);
  }
  const skipped: number[] = [];
  let startIndex = 0;
  for (const [index, agentKey] of order.entries()) {
    if (done.get(index + 1) !== agentKey) break;
    skipped.push(index + 1);
    startIndex = index + 1;
  }
  return { startIndex, skipped };
}

/** السلسلة كلها خلصت خلاص — مفيش حاجة تتشغّل. */
export function resumeIsComplete(point: ResumePoint, order: string[]): boolean {
  return point.startIndex >= order.length;
}
