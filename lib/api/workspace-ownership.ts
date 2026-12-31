// Whether a workspace is one of the caller's.
//
// Kept apart from the route helper on purpose: this is the rule, and a rule that can only be tested
// behind `next/server` and a live session is a rule nobody runs on a laptop.
export type Caller = {
  userId: string;
  /** Every workspace the caller is a member of — read access. */
  workspaceIds: string[];
  /**
   * The ones they may write in: `owner` or `editor`. A `viewer` is a member like any other for reading,
   * and that is exactly why the write rule cannot be `workspaceIds.includes(id)`: a read-only teammate
   * would pass it. Absent means «no write rights known», which is the safe reading, not «all of them».
   */
  editorWorkspaceIds?: string[];
};

/** The workspace named by a page id, a cookie or a query string is the caller's only if it is one of
 *  the memberships that came back for this user. Nothing else in the request is believed. */
export function ownsWorkspace(caller: Caller, workspaceId: string | null | undefined): boolean {
  const wanted = String(workspaceId ?? "").trim();
  return wanted !== "" && caller.workspaceIds.includes(wanted);
}

/** Membership is reading. Changing a shop's data needs `owner` or `editor` on that workspace. */
export function canEditWorkspace(caller: Caller, workspaceId: string | null | undefined): boolean {
  const wanted = String(workspaceId ?? "").trim();
  if (wanted === "") return false;
  return (caller.editorWorkspaceIds ?? []).includes(wanted);
}
