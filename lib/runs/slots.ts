// The slots a copy library is written against.
//
// A stage asked for «twenty different copies» answers with twenty hooks over one body: the model
// varies what it can see and repeats what it cannot. Telling it not to repeat is a request; giving
// each record its own slot is a constraint. A slot is a channel, an awareness stage and an
// objection, all taken from the matrix stage 12 built — so the variety comes from the brand's own
// plan, never from the copy stage inventing angles.

export type Slot = { channel: string; journey: string; objection: string; ref: string };

/** The value a row gives a field, written as a tag or as a plain cell: both are the row saying it. */
const tagValue = (row: string, tag: string): string => {
  const text = String(row);
  const bracketed = text.match(new RegExp(`\\[${tag}\\s*:\\s*([^\\]]+)\\]`));
  if (bracketed) return bracketed[1]!.trim();
  const bare = text.match(new RegExp(`${tag}\\s*:\\s*([^|←\\[\\]]+)`));
  return bare ? bare[1]!.trim() : "";
};

/**
 * Slots from the matrix rows: one per (channel, journey) the stage actually planned, and the
 * objections it named. When the matrix holds fewer rows than the library needs, the slots are
 * widened by pairing the matrix's own channels with its own objections — still the brand's plan,
 * just crossed, never invented.
 */
export function slotsFromMatrix(matrix: string[], objections: string[], need: number): Slot[] {
  const pairs: Array<{ channel: string; journey: string }> = [];
  for (const row of matrix) {
    const channel = tagValue(row, "قناة");
    const journey = tagValue(row, "رحلة");
    if (!channel || !journey) continue;
    const key = `${channel}|${journey}`;
    if (!pairs.some((pair) => `${pair.channel}|${pair.journey}` === key)) pairs.push({ channel, journey });
  }
  const objectionsClean = [...new Set(objections.map((o) => String(o).trim()).filter(Boolean))];
  const slots: Slot[] = [];
  const push = (channel: string, journey: string, objection: string) => {
    if (slots.length >= need) return;
    const ref = `${channel} / ${journey}${objection ? ` / ${objection}` : ""}`;
    if (slots.some((slot) => slot.ref === ref)) return;
    slots.push({ channel, journey, objection, ref });
  };
  for (const pair of pairs) push(pair.channel, pair.journey, "");
  // Fewer planned rows than records: cross them with the objections the playbook already names.
  for (const pair of pairs) for (const objection of objectionsClean) push(pair.channel, pair.journey, objection);
  return slots;
}

/** The angle each record says it came from. Twenty records need twenty different ones. */
export function duplicateAngleErrors(rows: Array<{ angle_ref?: unknown }>): string[] {
  const refs = rows.map((row) => String(row?.angle_ref ?? "").trim());
  if (refs.every((ref) => !ref)) return [];
  const seen = new Set<string>();
  const repeated: string[] = [];
  for (const ref of refs) {
    if (!ref) continue;
    if (seen.has(ref)) repeated.push(ref);
    seen.add(ref);
  }
  if (repeated.length) return [`duplicate_angle: ${repeated.length} سطر واخد نفس الخانة (${repeated[0]}) — كل سطر لازم يكون من خانة مختلفة في المصفوفة.`];
  return [];
}
