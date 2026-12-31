// Which shop a write lands in.
//
// The route used to take the caller's first membership: `.limit(1)` on `memberships`, no role, no order.
// A person who belongs to two shops — the normal case once a merchant opens a second brand, and the
// normal case for anyone invited to someone else's — wrote the product into whichever row the database
// returned first, and nothing on the screen said so. Being a member is not the same as editing either:
// a `viewer` passed the same check.
//
// So the workspace comes from the request, in this order, and is checked against the memberships that
// came back for this user:
//   1. what the screen said (`x-workspace-id` header, then `workspaceId` in the body) — an order;
//   2. the shop the person picked (the `mma_ws` cookie) — a hint;
//   3. the only editable shop they have — a single answer is not a guess.
// Two editable shops and nothing named is refused with a question, not answered with the first row.
//
// An order and a hint are not the same thing, and treating them the same closed the product on new
// accounts: `mma_ws` outlives the session that set it, so a browser that had ever been used by another
// account carried a workspace id that account could not edit. Every write then answered «المتجر ده مش
// تابع لحسابك» to a merchant who had no shop at all — a wrong statement, and a dead end: the product, the
// image and the publish all refused for the same reason with nothing to click. A hint that points
// nowhere is dropped and the next step answers; only an order from the screen can refuse, and the two
// refusals say which of the two things went wrong.
export type Membership = { workspaceId: string; role: string };

export type Resolved = { ok: true; workspaceId: string; source: "request" | "cookie" | "only" } | { ok: false; code: string; status: number; message: string };

export const EDIT_ROLES = new Set(["owner", "editor"]);

export function resolveWorkspace(input: { explicit?: string | null; cookie?: string | null; memberships: Membership[] }): Resolved {
  const editable = input.memberships.filter((row) => EDIT_ROLES.has(row.role) && row.workspaceId);
  const editableIds = editable.map((row) => row.workspaceId);
  const mine = (id: string) => input.memberships.some((row) => row.workspaceId === id);

  // An order: the screen named this shop, so a refusal is the answer — but it says what it knows. A
  // membership the person holds without an edit right is a different sentence from an id that is not on
  // the account at all, and neither one claims the shop belongs to somebody else.
  const explicit = String(input.explicit ?? "").trim();
  if (explicit) {
    if (editableIds.includes(explicit)) return { ok: true, workspaceId: explicit, source: "request" };
    return mine(explicit)
      ? { ok: false, code: "workspace_read_only", status: 403, message: "انت عضو في المتجر ده بس مش من حقك تعدّل فيه — تحتاج صلاحية تعديل." }
      : { ok: false, code: "workspace_forbidden", status: 403, message: "مش لاقي المتجر ده على حسابك — اختاري متجر من قايمة متاجرك." };
  }

  // A hint: the picker's cookie. It counts when it names a shop they may edit; a shop they belong to but
  // cannot edit still refuses, because the person did pick it and writing somewhere else would hide the
  // mistake. An id that is not on their account is a leftover from another session or another account, and
  // dropping it is the whole point: the next step answers instead of the write dying here.
  const picked = String(input.cookie ?? "").trim();
  if (picked) {
    if (editableIds.includes(picked)) return { ok: true, workspaceId: picked, source: "cookie" };
    if (mine(picked)) {
      return { ok: false, code: "workspace_read_only", status: 403, message: "انت عضو في المتجر ده بس مش من حقك تعدّل فيه — تحتاج صلاحية تعديل." };
    }
  }

  if (editableIds.length === 1) return { ok: true, workspaceId: editableIds[0] as string, source: "only" };
  if (editableIds.length === 0) {
    return { ok: false, code: "no_workspace", status: 403, message: "لسه مفيش متجر على حسابك — اعمل متجر الأول من /themes، وبعدها ارجع للحفظ." };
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
