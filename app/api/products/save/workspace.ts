// Which shop a product write lands in.
//
// The route used to take the caller's first membership: `.limit(1)` on `memberships`, no role, no order.
// A person who belongs to two shops — the normal case once a merchant opens a second brand, and the
// normal case for anyone invited to someone else's — wrote the product into whichever row the database
// returned first, and nothing on the screen said so. Being a member is not the same as editing either:
// a `viewer` passed the same check.
//
// So the workspace comes from the request, in this order, and is checked against the memberships that
// came back for this user:
//   1. what the screen said (`x-workspace-id` header, then `workspaceId` in the body);
//   2. the shop the person picked (the `mma_ws` cookie);
//   3. the only editable shop they have — a single answer is not a guess.
// Two editable shops and nothing named is refused with a question, not answered with the first row.
export type Membership = { workspaceId: string; role: string };

export type Resolved = { ok: true; workspaceId: string; source: "request" | "cookie" | "only" } | { ok: false; code: string; status: number; message: string };

export const EDIT_ROLES = new Set(["owner", "editor"]);

export function resolveWorkspace(input: { explicit?: string | null; cookie?: string | null; memberships: Membership[] }): Resolved {
  const editable = input.memberships.filter((row) => EDIT_ROLES.has(row.role) && row.workspaceId);
  const editableIds = editable.map((row) => row.workspaceId);

  const asked: Array<{ wanted: string; source: "request" | "cookie" }> = [];
  const explicit = String(input.explicit ?? "").trim();
  if (explicit) asked.push({ wanted: explicit, source: "request" });
  const picked = String(input.cookie ?? "").trim();
  if (picked) asked.push({ wanted: picked, source: "cookie" });

  for (const { wanted, source } of asked) {
    if (editableIds.includes(wanted)) return { ok: true, workspaceId: wanted, source };
    // Named, and not theirs to edit. Falling back to another shop would hide the mistake; the answer is
    // «no», and it says which of the two things went wrong.
    const known = input.memberships.some((row) => row.workspaceId === wanted);
    return known
      ? { ok: false, code: "workspace_read_only", status: 403, message: "انت عضو في المتجر ده بس مش من حقك تعدّل فيه — تحتاج صلاحية تعديل." }
      : { ok: false, code: "workspace_forbidden", status: 403, message: "المتجر ده مش تابع لحسابك." };
  }

  if (editableIds.length === 1) return { ok: true, workspaceId: editableIds[0] as string, source: "only" };
  if (editableIds.length === 0) {
    return { ok: false, code: "no_workspace", status: 403, message: "مفيش متجر من حقك تعدّل فيه على الحساب ده." };
  }
  return { ok: false, code: "workspace_required", status: 400, message: "عندك أكتر من متجر — اختاري المتجر اللي بتشتغلي عليه الأول، وبعدها الحفظ." };
}

/** The `mma_ws` cookie out of a raw Cookie header. The browser may edit it, so it is only a hint here. */
export function cookieWorkspace(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "mma_ws") {
      const value = rest.join("=").trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}
