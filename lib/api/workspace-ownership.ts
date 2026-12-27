// Whether a workspace is one of the caller's.
//
// Kept apart from the route helper on purpose: this is the rule, and a rule that can only be tested
// behind `next/server` and a live session is a rule nobody runs on a laptop.
export type Caller = { userId: string; workspaceIds: string[] };

/** The workspace named by a page id, a cookie or a query string is the caller's only if it is one of
 *  the memberships that came back for this user. Nothing else in the request is believed. */
export function ownsWorkspace(caller: Caller, workspaceId: string | null | undefined): boolean {
  const wanted = String(workspaceId ?? "").trim();
  return wanted !== "" && caller.workspaceIds.includes(wanted);
}
