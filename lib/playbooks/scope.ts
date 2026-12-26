// Which playbooks a stage actually reads.
//
// Today every active playbook goes to every stage, which is fine while there are three of them and
// wrong as soon as there are thirty: a media-buying playbook has no business inside a copy stage, and
// a stage buried in rules it cannot use answers worse, not better.
//
// A playbook with no stage_keys applies to every stage — that keeps today's behaviour as the default
// for every existing row. Scoping is off unless PLAYBOOK_SCOPING=on, and with it off the list that
// reaches a stage is exactly the list it received before this existed.

export type Playbook = {
  id?: string;
  kind: string;
  title: string;
  body: string;
  /** The stages this playbook applies to. Empty or missing means every stage. */
  stage_keys?: string[] | null;
  version?: number | null;
};

export function playbookScopingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.PLAYBOOK_SCOPING === "on";
}

/** Does this playbook name this stage, or name nothing at all? */
export function appliesTo(playbook: Playbook, stageKey: string): boolean {
  const keys = playbook.stage_keys;
  if (!keys || keys.length === 0) return true;
  return keys.some((key) => key.trim() === stageKey);
}

/**
 * The playbooks a stage reads. With scoping off the input comes back unchanged — same array, same
 * order, same length — so nothing about a run changes until the setting is on.
 */
export function playbooksForStage(all: Playbook[], stageKey: string, env: Record<string, string | undefined> = process.env): Playbook[] {
  if (!playbookScopingEnabled(env)) return all;
  return all.filter((playbook) => appliesTo(playbook, stageKey));
}

/** What a scoped playbook list leaves out for a stage, so the run can say it rather than stay silent. */
export function excludedFor(all: Playbook[], stageKey: string, env: Record<string, string | undefined> = process.env): Playbook[] {
  if (!playbookScopingEnabled(env)) return [];
  return all.filter((playbook) => !appliesTo(playbook, stageKey));
}
