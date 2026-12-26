// Who judges a stage.
//
// By default only the three stages the roster marks as judged get an independent judge call; the
// rest are checked by their contract, which costs nothing extra. A merchant who wants a real quality
// number on every stage can turn that on — and pays the tokens for it, which is why it is off.
import { JUDGED_STAGES } from "./execute";

export const JUDGE_SETTING_KEY = "qa.independent_judge";

/** `1` (or `true`/`on`) means every stage is judged; anything else keeps the default three. */
export function independentJudgeOn(raw: unknown): boolean {
  if (raw === true) return true;
  if (typeof raw === "number") return raw === 1;
  const text = String(raw ?? "").trim().toLowerCase();
  return text === "1" || text === "true" || text === "on";
}

/** The set handed to the stage runner: every agent when the switch is on, the default three when not. */
export function judgeStagesFor(enabled: boolean, agentKeys: string[]): Set<string> {
  return enabled ? new Set(agentKeys) : new Set(JUDGED_STAGES);
}
