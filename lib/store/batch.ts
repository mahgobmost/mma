// A free Cloudflare Worker dies after 50 subrequests, and it dies at the end of the queue: the last
// pages of a whole-catalogue sync never got their write, and the run still said "ok". So a sync call
// is a window over the catalogue, not the whole thing, and the window is sized in subrequests.

/** What one page can cost: readStorePage tries twice, and a state is written once. */
export const SUBREQUESTS_PER_PAGE = 3;

/** The first call of the list is not free either. */
export const SUBREQUESTS_PER_CALL = 1;

/** The free plan's ceiling. Half of it stays free for retries and the odd extra read. */
export const SUBREQUEST_LIMIT = 50;

export const SYNC_BATCH = 8;
export const SYNC_BATCH_MAX = 12;

/** Worst case subrequests for a window of this many pages, list call included. */
export function worstCaseSubrequests(count: number): number {
  return SUBREQUESTS_PER_CALL + Math.max(0, count) * SUBREQUESTS_PER_PAGE;
}

export type Window = { offset: number; limit: number; count: number; done: boolean; nextOffset: number | null };

/**
 * Where this call starts and stops. The offset is clamped into the catalogue so a resumed run can
 * never start past the end or go backwards, and "done" is decided here so the caller cannot loop
 * forever on a stale offset.
 */
export function batchWindow(total: number, offset: number, limit: number): Window {
  const safeTotal = Math.max(0, Math.trunc(total) || 0);
  const asked = Math.trunc(limit) || SYNC_BATCH;
  const size = Math.max(1, Math.min(asked, SYNC_BATCH_MAX));
  const start = Math.max(0, Math.min(Math.trunc(offset) || 0, safeTotal));
  const count = Math.max(0, Math.min(size, safeTotal - start));
  const done = start + count >= safeTotal;
  return { offset: start, limit: size, count, done, nextOffset: done ? null : start + count };
}
