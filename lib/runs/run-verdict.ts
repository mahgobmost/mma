// «شغالة» و«التشغيلة ماخلصتش» على نفس الشاشة — حالة واحدة بتتحكي بحكايتين.
//
// القايمة كانت بتقرا `runs.status` زي ما هو، والبانر بيقرا نفس العمود ويقول عكسه، والعدّاد بيعدّ المخرج
// المكتوب للمرحلة اللي وقفت كأنه إنجاز. الرن اللي مات في النص بيفضل `running` في القاعدة للأبد (مفيش
// استدعاء حي يكتب غيره)، فالشاشة كانت بتقول «شغالة» لرن ميت.
//
// الحكم هنا واحد، ومنه بيتولد اسم الحالة والبانر والعدّاد — عشان مايقدروش يختلفوا.
export type StageMark = { status: string; hasOutput: boolean };

export type RunVerdict = {
  label: string;
  tone: "success" | "error" | "warning" | "neutral";
  /** السطر اللي تحت العنوان: اللي خلص فعلًا، واللي وقف ومعاه مخرج، واللي فشل. */
  line: string;
  passed: number;
  stopped: number;
  failed: number;
  withOutput: number;
  stoppedWithOutput: number;
  total: number;
  /** الرن مكتوب عليه «شغال» بس مفيش مرحلة اتحركت من مدة — ده رن واقف مش شغال. */
  stalled: boolean;
};

/** استدعاء واحد بيشيل مرحلة واحدة، فالمرحلة اللي عدّت ٥ دقايق من غير حركة مش شغالة. */
export const STALL_MINUTES = 5;

export function runVerdict(input: { status: string | null; stages: StageMark[]; lastMoveAt?: string | null; now?: number }): RunVerdict {
  const stages = input.stages ?? [];
  const total = stages.length;
  const passed = stages.filter((stage) => stage.status === "done").length;
  const stopped = stages.filter((stage) => stage.status === "flagged").length;
  const failed = stages.filter((stage) => stage.status === "rejected").length;
  const withOutput = stages.filter((stage) => stage.hasOutput).length;
  const stoppedWithOutput = stages.filter((stage) => stage.status === "flagged" && stage.hasOutput).length;

  const lastMove = input.lastMoveAt ? Date.parse(input.lastMoveAt) : NaN;
  const now = input.now ?? Date.now();
  const quietMinutes = Number.isFinite(lastMove) ? (now - lastMove) / 60000 : Number.POSITIVE_INFINITY;
  const status = input.status ?? "";
  const stalled = status === "running" && total > 0 && quietMinutes >= STALL_MINUTES;

  const label =
    status === "done" ? "خلصت"
      : status === "paused_approval" ? "موقوفة"
        : status === "failed" ? "فشلت"
          : status === "canceled" ? "اتلغت"
            : status === "queued" ? "في الطابور"
              : status === "running" ? (stalled ? "موقوفة" : "شغالة")
                : "حالتها مش مسجّلة";
  const tone: RunVerdict["tone"] =
    status === "done" ? "success" : status === "running" && !stalled ? "neutral" : status === "paused_approval" ? "warning" : "error";

  const parts = [`${passed} مرحلة خلصت من ${total}`];
  if (stoppedWithOutput > 0) parts.push(`${stoppedWithOutput} موقوفة ومعاها مخرج`);
  if (stopped > stoppedWithOutput) parts.push(`${stopped - stoppedWithOutput} موقوفة من غير مخرج`);
  if (failed > 0) parts.push(`${failed} فشلت`);
  if (withOutput > passed + stoppedWithOutput) parts.push(`${withOutput - passed - stoppedWithOutput} ليها مخرج وماعدّتش`);

  return { label, tone, line: parts.join(" — "), passed, stopped, failed, withOutput, stoppedWithOutput, total, stalled };
}
