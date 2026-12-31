// The one place an agent's key is built, and the one place it is read back.
//
// A key is `agent_` followed by the prompt's own registry number: `agent_10` is prompt 10, the
// positioning agent, and every skill filed under `agent_10` is `strategy.positioning-*`. The roster
// seed used to build it as `agent_${number - 2}`, which put every agent two numbers off its own
// prompt — a positioning agent loaded the research skills, and the critic was not the critic. A key
// that is built in two places drifts in one of them, so it is built here only.
export const AGENT_KEY_PREFIX = "agent_";

/** The key for a registry number. Throws rather than build a key no roster can match. */
export function agentKeyFor(number: number): string {
  if (!Number.isInteger(number) || number < 1) {
    throw new Error(`agent_key_bad_number:${String(number)}`);
  }
  return `${AGENT_KEY_PREFIX}${number}`;
}

/** The registry number a key names, or null when the key is not one this system builds. */
export function agentNumberFromKey(key: string): number | null {
  const match = /^agent_(\d+)$/.exec(key.trim());
  if (!match) return null;
  const number = Number(match[1]);
  return Number.isInteger(number) && number >= 1 ? number : null;
}
