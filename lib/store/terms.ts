// «موافق على الشروط» is a box the customer ticks and the server checks.
//
// A checkbox in the form is a picture of consent: the request that places the order can arrive without
// it, from a browser that never rendered the box, and nothing refuses. So the rule lives here and both
// order routes ask it — the store's product form always, a landing page only when the merchant turned
// the box on for that page (an older published page has no box, and refusing its orders would close a
// shop that never asked for one).
//
// The wording is the refusal the customer reads, and it names both documents: the terms and the return
// policy, because those are the two the box stands for.
export const TERMS_CODE = "terms_not_accepted";

export type TermsProblem = { code: string; message: string };

export function termsProblem(input: { accepted: unknown; required: boolean }): TermsProblem | null {
  if (!input.required) return null;
  if (input.accepted === true) return null;
  return {
    code: TERMS_CODE,
    message: "لازم توافق على الشروط وسياسة الاسترجاع قبل ما نبعت الأوردر — علّم على المربع وجرّب تاني.",
  };
}

/** A page carries the box only when the merchant turned it on; absent means «the shop never asked». */
export function termsRequired(options: unknown): boolean {
  return (options as { requireTerms?: unknown } | null)?.requireTerms === true;
}
