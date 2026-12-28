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
  // The matrix is the plan the copy stage builds its slots from: twenty rows means twenty distinct
  // channel × journey cells to write against, so the copy stage never has to invent an angle.
  agent_12: { min: 20, unit: "خانة في المصفوفة", cells: 2 },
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

/** The words of a cell, comparable: no tags, no digits-as-different, no punctuation. */
const words = (cell: string): string[] =>
  String(cell)
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[«»"'“”\u064B-\u0652]/g, "")
    .split(/[\s|←،,.!?؟:;()\-–—]+/)
    .map((w) => w.trim())
    .filter(Boolean);

/** How much of two cells is the same words, 0..1. */
function overlap(a: string, b: string): number {
  const left = new Set(words(a));
  const right = new Set(words(b));
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const w of left) if (right.has(w)) shared += 1;
  return shared / Math.max(left.size, right.size);
}

/**
 * Two records that say the same thing are one record.
 *
 * The copy stage returned four lines whose hook changed and whose body was the same sentence four
 * times: «ساعة T Ultra بـ٦٩٩ بدل ١٢٩٠». Counted as four, it passed nothing a merchant can run —
 * twenty hooks over one body is one ad in twenty costumes. A record is compared to the ones before
 * it by its hook cell and by its body cell, on the words rather than the punctuation.
 */
export const DUPLICATE_COLUMNS: Record<string, { hook: number; body: number }> = {
  agent_15: { hook: 0, body: 1 },
  agent_14: { hook: 0, body: 1 },
};

export function duplicateErrors(agentKey: string, rows: string[]): string[] {
  const columns = DUPLICATE_COLUMNS[agentKey];
  if (!columns) return [];
  const cell = (row: string, index: number): string => {
    const bare = String(row).replace(/\[[^\]]*\]/g, " ");
    const parts = bare.includes("|") ? bare.split("|") : bare.split("←");
    return String(parts[index] ?? "").trim();
  };
  // The body carries the offer, and the offer is one sentence: twenty copies of one product will
  // repeat it. What must differ is the hook and the slot the row was written for — a repeated body
  // on two different slots is the same offer said to two different people, which is the point.
  // A repeated body on the SAME slot is one ad written twice, and that is what this refuses.
  const slotOf = (row: string): string => {
    const match = String(row).match(/\[خانة:\s*([^\]]+)\]/);
    return match ? match[1]!.trim() : "";
  };
  const out: string[] = [];
  const seenHooks: string[] = [];
  const seenBodies: string[] = [];
  const bodySlots = new Map<string, Set<string>>();
  const dupHooks: string[] = [];
  const dupBodies: string[] = [];
  for (const row of rows) {
    const hook = cell(row, columns.hook);
    const body = cell(row, columns.body);
    if (hook && seenHooks.some((other) => overlap(other, hook) >= 0.8)) dupHooks.push(hook);
    const slot = slotOf(row);
    if (body) {
      const sameBody = seenBodies.filter((other) => overlap(other, body) >= 0.8);
      const slotsFor = bodySlots.get(body) ?? new Set<string>();
      const collides = sameBody.length > 0 && (slot === "" || slotsFor.has(slot));
      if (collides) dupBodies.push(body);
      slotsFor.add(slot);
      bodySlots.set(body, slotsFor);
    }
    if (hook) seenHooks.push(hook);
    if (body) seenBodies.push(body);
  }
  if (dupHooks.length) out.push(`duplicate_hook: ${dupHooks.length} سطر هوكه مكرر أو قريب جدًا من سطر قبله (${(dupHooks[0] ?? "").slice(0, 60)}) — الهوك المتكرر مش زاوية جديدة.`);
  if (dupBodies.length) out.push(`duplicate_body: ${dupBodies.length} سطر جسمه هو نفس جسم سطر قبله (${(dupBodies[0] ?? "").slice(0, 60)}) — نفس الجملة بهوك مختلف مش كوبي جديد.`);
  return out;
}

/**
 * The slot a row says it came from, as a tag: [خانة: إنستجرام / واعي بالمشكلة / السعر].
 * Twenty records need twenty different slots — the same slot twice is the same ad twice.
 */
export function duplicateAngleTagErrors(agentKey: string, rows: string[]): string[] {
  if (!DUPLICATE_COLUMNS[agentKey]) return [];
  const refs = rows.map((row) => {
    const match = String(row).match(/\[خانة:\s*([^\]]+)\]/);
    return match ? match[1]!.trim() : "";
  });
  if (!refs.some(Boolean)) return [];
  const missing = refs.filter((ref) => !ref).length;
  const seen = new Set<string>();
  const repeated = refs.filter((ref) => {
    if (!ref) return false;
    if (seen.has(ref)) return true;
    seen.add(ref);
    return false;
  });
  const out: string[] = [];
  if (missing) out.push(`angle_ref_missing: ${missing} سطر مش حامل [خانة: …] — كل سطر لازم يقول الخانة اللي اتولد منها.`);
  if (repeated.length) out.push(`duplicate_angle: ${repeated.length} سطر واخد نفس الخانة (${repeated[0]}) — كل سطر من خانة مختلفة.`);
  return out;
}
