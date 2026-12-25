// Which proposals the owner's standing rule approves without him looking.
//
// His words: approve automatically every proposal whose source is a quote from its own page
// (FACT + quote + URL); a proposal whose source is not the page waits for him. So the test is
// on the source, not on the tag alone: a FACT whose source is a review pass is still his call.

export type ProposalLike = { tag: string; source: string | null };

const PAGE_SOURCE = /^https?:\/\/\S+$/i;
const NOT_A_PAGE = /qa_review|qa_reviewer|internal|manual/i;

export function isPageSourced(proposal: ProposalLike): boolean {
  const tag = String(proposal.tag ?? "").trim().toUpperCase();
  const source = String(proposal.source ?? "").trim();
  if (tag !== "FACT") return false;
  if (!PAGE_SOURCE.test(source)) return false;
  if (NOT_A_PAGE.test(source)) return false;
  return true;
}

export function splitFields<T extends ProposalLike>(proposals: T[]): { auto: T[]; waitForOwner: T[] } {
  const auto: T[] = [];
  const waitForOwner: T[] = [];
  for (const p of proposals) (isPageSourced(p) ? auto : waitForOwner).push(p);
  return { auto, waitForOwner };
}
