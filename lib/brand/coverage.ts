// How full the brain is, counted honestly.
//
// The 93 fields are not one kind of thing. Some are inputs the owner or his pages supply
// (brand, market, audience, offers). Others are outputs the stages produce (creative, copy,
// media, lifecycle, learning, qa, campaigns, content). A single "17 of 93" mixes the two, so it
// reads as failure when the inputs are half full and the chain simply has not run.

export const OUTPUT_SECTIONS = ["campaigns", "content", "copy", "creative", "learning", "lifecycle", "media", "qa"];

export type FieldState = { section: string; filled: boolean };
export type Coverage = { filled: number; total: number; percent: number | null };

function coverageOf(states: FieldState[]): Coverage {
  const total = states.length;
  const filled = states.filter((s) => s.filled).length;
  return { filled, total, percent: total > 0 ? Math.round((filled / total) * 1000) / 10 : null };
}

export function isOutputSection(section: string): boolean {
  return OUTPUT_SECTIONS.includes(section);
}

export function splitCoverage(states: FieldState[]): { inputs: Coverage; outputs: Coverage; overall: Coverage } {
  return {
    inputs: coverageOf(states.filter((s) => !isOutputSection(s.section))),
    outputs: coverageOf(states.filter((s) => isOutputSection(s.section))),
    overall: coverageOf(states),
  };
}
