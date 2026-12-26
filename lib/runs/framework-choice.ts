// "Which framework did you use, and why" — the why made checkable.
//
// The spec asks every stage to pick a framework rather than answer from instinct. `frameworks_used`
// already records the names, and a list of names is not a reason: a model can write "AIDA" under any
// stage and be right by luck. This module makes the reason itself pass a check — it has to name a
// framework the stage says it used, and it has to say why in words that connect (لأن / بدل / عشان).
//
// Off unless FRAMEWORK_REASON=on. With it off, nothing here runs and no output changes.
//
// A second, separate switch: FRAMEWORK_LIBRARY=on hands the stage the library in `lib/frameworks/library.ts`
// and refuses a framework name the library does not have. Off, a stage may still name anything it likes —
// which is the behaviour every stored run was judged by.

import { frameworkLibraryEnabled, libraryLines, unknownFrameworks } from "../frameworks/library";

/** The field the reason lives in. Optional on the contract so runs stored before this still validate. */
export const FRAMEWORK_REASON_FIELD = "framework_reason";

/** Why this one: a causal connective. Without one the sentence is a description. */
const CAUSE_MARKERS = ["لأن", "لان", "عشان", "علشان", "بسبب", "لأنه", "لأنها", "بما إن", "because", "since", "as it"];

/**
 * Why not the other one. The spec asks the stage to justify the choice, and a choice justified only
 * from the inside ("it asks what job the customer hires it for") is a description of the framework,
 * not a reason it beat the alternative.
 */
const CONTRAST_MARKERS = ["بدل", "لكن", "بينما", "مش مناسب", "مترفض", "اترفض", "instead", "rather", "whereas", "over "];

/** Phrases that fill the length requirement without saying anything. Rejected as-is. */
const BOILERPLATE = [
  "الفريمورك مناسب للمرحلة",
  "الأنسب للمرحلة",
  "مناسب للمرحلة دي",
  "أفضل فريمورك",
  "the best framework",
  "best fit for this stage",
];

export function frameworkReasonEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.FRAMEWORK_REASON === "on";
}

/** Arabic and Latin spelling drift: أ/ا, ة/ه, ى/ي, and case. Enough to match a name the stage wrote. */
function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export type FrameworkChoice = {
  /** The frameworks the stage says it used, de-duplicated by normalised name. */
  frameworks: string[];
  /** The reason, or null when the stage said nothing. */
  reason: string | null;
};

type Readable = { frameworks_used?: unknown; framework_reason?: unknown };

export function readFrameworkChoice(output: Readable): FrameworkChoice {
  const raw = Array.isArray(output.frameworks_used) ? output.frameworks_used : [];
  const seen = new Set<string>();
  const frameworks: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const name = item.trim();
    if (!name) continue;
    const key = normalise(name);
    if (seen.has(key)) continue;
    seen.add(key);
    frameworks.push(name);
  }
  const reason = typeof output.framework_reason === "string" ? output.framework_reason.trim() : null;
  return { frameworks, reason: reason && reason.length ? reason : null };
}

/** Minimum characters for a reason. Short enough for one honest sentence, long enough to be one. */
export const MIN_REASON_CHARS = 40;

/**
 * Errors that block an output when the setting is on. Empty when it is off, so a stored run and a
 * fresh run are judged by exactly the rules they were judged by before.
 */
export function frameworkChoiceErrors(output: Readable, env: Record<string, string | undefined> = process.env): string[] {
  if (!frameworkReasonEnabled(env)) return [];
  const { frameworks, reason } = readFrameworkChoice(output);
  const errors: string[] = [];

  if (frameworks.length === 0) errors.push("framework_missing: مفيش فريمورك مسمّى في frameworks_used.");
  if (reason === null) {
    errors.push(`framework_reason_missing: ${FRAMEWORK_REASON_FIELD} مطلوب — ليه الفريمورك ده للمرحلة دي.`);
    return errors;
  }

  const text = normalise(reason);
  if (reason.length < MIN_REASON_CHARS) errors.push(`framework_reason_short: السبب ${reason.length} حرف، والحد ${MIN_REASON_CHARS}.`);

  if (BOILERPLATE.some((phrase) => text === normalise(phrase))) {
    errors.push("framework_reason_boilerplate: جملة عامة ملهاش علاقة بالمرحلة.");
  }

  if (frameworks.length && !frameworks.some((name) => text.includes(normalise(name)))) {
    errors.push("framework_reason_unrelated: السبب مش بيسمّي أي فريمورك من اللي اتقال إنه استُخدم.");
  }

  if (!CAUSE_MARKERS.some((marker) => text.includes(normalise(marker)))) {
    errors.push("framework_reason_no_why: مفيش رابط سبب (لأن · عشان · بسبب) — ده وصف، مش سبب.");
  }
  if (!CONTRAST_MARKERS.some((marker) => text.includes(normalise(marker)))) {
    errors.push("framework_reason_no_alternative: مفيش بديل مرفوض (بدل · لكن · بينما) — لازم تقول ليه ده مش غيره.");
  }

  if (frameworkLibraryEnabled(env)) {
    const unknown = unknownFrameworks(frameworks);
    if (unknown.length) {
      errors.push(`framework_not_in_library: ${unknown.join(" · ")} — مش في المكتبة، واسم مش موجود مش فريمورك.`);
    }
  }

  return errors;
}

/** The library, handed to the stage only when its own switch is on. */
export function frameworkLibraryInstruction(env: Record<string, string | undefined> = process.env): string {
  return frameworkLibraryEnabled(env) ? libraryLines().join("\n") : "";
}

/** The instruction added to the contract only when the setting is on. */
export function frameworkInstruction(): string {
  return [
    "",
    `اختيار الفريمورك إلزامي: ${FRAMEWORK_REASON_FIELD} — جملة واحدة تقول ليه الفريموركات اللي في frameworks_used`,
    "هي الصح للمرحلة دي، وإيه اللي كان ممكن يتستخدم بدلها وليه مترفض. لازم تسمّي فريمورك من اللي استخدمته،",
    "ولازم فيها رابط سبب (لأن · عشان · بسبب) وبديل مرفوض (بدل · لكن · بينما). «مناسب للمرحلة» لوحدها مرفوضة.",
  ].join("\n");
}
