// «التشغيل وقف فين، وبرقم إيه» — سطر واحد، من رد السيرفر نفسه.
//
// العطل اللي الحارس ده اتولد منه: «ابدأ التشغيل» كان بيعرض «بدأ»، والتشغيلة بتموت في المرحلة ٥.
// اللي بيشوف الشاشة مش عارف لا وقفت فين ولا رقم التشغيل اللي يتابع بيه — وده نفس كدب «اعتمدت».
// الرسالة بتتكوّن من الرد (رسالة السيرفر + المرحلة + العدد + رقم التشغيل)، ومفيش رقم بيتكتب من عندنا.
import { toArabicDigits } from "../text/digits";

export type StopFacts = {
  message?: string | null;
  runId?: string | null;
  stoppedAtStage?: number | null;
  stagesPlanned?: number | null;
  stagesDone?: number | null;
};

const FALLBACK = "التشغيل مابدأش — جرّب تاني.";

export function stopLine(facts: StopFacts): string {
  const parts: string[] = [];
  parts.push(facts.message?.trim() ? facts.message.trim() : FALLBACK);
  if (typeof facts.stoppedAtStage === "number" && facts.stoppedAtStage > 0) {
    const of = typeof facts.stagesPlanned === "number" && facts.stagesPlanned > 0 ? ` من ${toArabicDigits(String(facts.stagesPlanned))}` : "";
    parts.push(`وقف عند المرحلة ${toArabicDigits(String(facts.stoppedAtStage))}${of}`);
  }
  if (typeof facts.stagesDone === "number" && facts.stagesDone > 0) parts.push(`خلّص ${toArabicDigits(String(facts.stagesDone))} مرحلة`);
  if (facts.runId?.trim()) parts.push(`رقم التشغيل ${facts.runId.trim()}`);
  return parts.join(" · ");
}
