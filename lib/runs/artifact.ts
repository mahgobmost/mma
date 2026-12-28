// What each artefact stage owes as a countable thing.
//
// The run that proved the chain end to end returned three copy lines for a stage whose job is a
// copy library, six angles for an angle library, and a one-line summary that said «تم كتابة
// الإعلانات». The summary read like success and the merchant had nothing to work with: a stage
// that describes its deliverable instead of delivering it used to pass every check, because the
// checks asked about shape and voice, never about how many usable records came out.
//
// A quota is the smallest number of records a person could actually work from. It is counted, not
// judged: rows of a table, each with the cells the stage was told to fill.

export type ArtefactQuota = {
  /** The fewest records the stage may return. */
  min: number;
  /** What one record is called, in the words the refusal uses. */
  unit: string;
  /** Cells a row needs, separated by "|" or "←". Zero means a plain line is enough. */
  cells: number;
};

export const ARTEFACT_QUOTA: Record<string, ArtefactQuota> = {
  agent_14: { min: 10, unit: "أنجل", cells: 4 },
  agent_15: { min: 20, unit: "كوبي", cells: 7 },
  agent_16: { min: 3, unit: "عرض", cells: 4 },
  agent_17: { min: 6, unit: "قسم في صفحة الهبوط", cells: 4 },
  agent_18: { min: 4, unit: "اعتراض بسكربت", cells: 2 },
  agent_19: { min: 3, unit: "تدفق", cells: 6 },
  agent_20: { min: 3, unit: "توصية", cells: 4 },
};

/** A sentence that announces the work instead of being it. */
const ANNOUNCEMENT = /^(تم\s|تمّ\s|فيما يلي|في السطور (ال)?تالية|هقوم|سنقوم|سيتم|جاري\s|إليك|اليك|دى خطة|هذه خطة)/;

export const cellsOf = (line: string): number => {
  const bare = String(line).replace(/\[[^\]]*\]/g, " ");
  const pipes = (bare.match(/\|/g) ?? []).length;
  if (pipes > 0) return pipes + 1;
  return (bare.match(/←/g) ?? []).length + 1;
};

/**
 * The refusal a stage gets when it announced the deliverable instead of returning it, or returned
 * fewer records than a person could work from. Empty when the stage is not an artefact stage.
 */
export function artefactErrors(agentKey: string, rows: string[]): string[] {
  const quota = ARTEFACT_QUOTA[agentKey];
  if (!quota) return [];
  const out: string[] = [];
  const kept = rows.map((row) => String(row ?? "").trim()).filter(Boolean);
  const full = kept.filter((row) => cellsOf(row) >= quota.cells);

  if (full.length < quota.min) {
    out.push(
      `describe_instead_of_deliver: ${full.length} ${quota.unit} كامل من ${quota.min} — المرحلة دي مطلوب منها الأرتيفاكت نفسه في recommendations، كل سطر ${quota.cells} خانات مفصولة بـ«|»، مش وصف للي عملته.`,
    );
  }
  return out;
}

/** A field that opens by announcing itself is a summary of work, not the work. */
export function announcementErrors(fields: Array<[string, string]>): string[] {
  const out: string[] = [];
  for (const [name, value] of fields) {
    const text = String(value ?? "").trim();
    if (!text) continue;
    if (ANNOUNCEMENT.test(text)) out.push(`announces_instead_of_delivers: ${name} بيبدأ بـ«${text.slice(0, 40)}» — ممنوع «تم/فيما يلي/سيتم». اكتب المخرج نفسه.`);
  }
  return out;
}

/**
 * The skills a stage says it used. The library is loaded by the code, so an id the library does not
 * have is a stage citing work that does not exist, and an empty list is a stage that cannot say
 * which part of its answer came from where.
 */
export function skillsUsedErrors(value: unknown, known: (id: string) => boolean): string[] {
  if (value === undefined) return ["skills_not_declared: مفيش skills_used — كل مخرج لازم يقول السكيلز اللي اشتغل بيها بالـid."];
  if (!Array.isArray(value)) return ["skills_not_array: skills_used لازم يكون مصفوفة ids."];
  const ids = value.map((v) => String(v ?? "").trim()).filter(Boolean);
  if (ids.length === 0) return ["skills_not_declared: skills_used فاضي — لازم id واحد على الأقل من مكتبة المرحلة."];
  const unknown = ids.filter((id) => !known(id));
  if (unknown.length) return [`unknown_skill: ${unknown.slice(0, 3).join(" · ")} — الـid ده مش في مكتبة المرحلة.`];
  return [];
}
