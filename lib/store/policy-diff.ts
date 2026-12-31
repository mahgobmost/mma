// Which policy lines did not land.
//
// The page-content route reads the stored row back and compares it field by field — pages, contact,
// pixels, sections. Policies were read into the same object and then **never compared**, so a write the
// database refused reported success: the merchant edits «سياسة الاستبدال», the screen says saved, the
// page still shows the old sentence. Same rule as the rest of the file: what was sent is compared with
// what came back, and a cleared line has to be gone.
export function policyMismatch(
  sent: Record<string, string>,
  stored: Record<string, string>,
  cleared: string[],
): string[] {
  const missing = Object.entries(sent)
    .filter(([key, value]) => stored[key] !== value)
    .map(([key]) => key);
  const stillThere = cleared.filter((key) => stored[key] !== undefined);
  return [...missing, ...stillThere];
}
