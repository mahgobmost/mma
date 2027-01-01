"use client";
// What this person may do in the store they have open.
//
// The database already refuses an «أوبريدر» who writes settings — it answers with a row-level security
// error. A screen that shows her the button anyway is a screen that teaches her to press things that
// fail. This reads her own team role once and answers the same question the database will.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type TeamRole = "owner" | "editor" | "viewer" | null;

/** «مش عارف» is its own answer, and it is not «لأ». */
export type RoleStatus = "loading" | "ready" | "no_rows" | "error" | "no_session" | "no_workspace";

export type RoleState = { role: TeamRole; status: RoleStatus; loading: boolean; message: string | null };

export const CHECKING = "بنتأكد من صلاحيتك…";

/** How long a screen waits for a session that has not landed yet before it says there is none. */
export const SESSION_WAIT_MS = 8000;

export function checkingState(): RoleState {
  return { role: null, status: "loading", loading: true, message: CHECKING };
}

/**
 * The state before anything is known — including before the workspace id arrives.
 *
 * This used to be «no workspace ⇒ viewer», and the first paint of a screen whose workspace id lands a
 * tick later therefore called a brand-new owner «مشاهد — قراءة بس»: a conclusion printed before the
 * question was asked. «لسه مش عارف» is its own answer, and it is not «لأ».
 */
export function initialRoleState(): RoleState {
  return checkingState();
}

export function sessionMissingState(): RoleState {
  return { role: "viewer", status: "no_session", loading: false, message: "مفيش جلسة مسجّلة على المتصفح ده — سجّلي الدخول تاني، والصلاحية بتتقرا لوحدها بعدها." };
}

export function noWorkspaceState(): RoleState {
  return { role: "viewer", status: "no_workspace", loading: false, message: "لسه مفيش متجر مفتوح — الصلاحية بتتقرا بعد ما المتجر يفتح." };
}

/**
 * The role from whatever the memberships read returned.
 *
 * Zero rows, one row, or several: the first known role wins, and anything else is the lowest one. Never
 * throws and never guesses upward — a permission is the one answer a screen must not invent.
 */
export function roleOf(rows: unknown): TeamRole {
  const list = Array.isArray(rows) ? rows : rows ? [rows] : [];
  for (const row of list) {
    const role = (row as { role?: unknown } | null)?.role;
    if (role === "owner" || role === "editor" || role === "viewer") return role;
  }
  return "viewer";
}

/**
 * What a memberships read means. A failed read is a role nobody knows, so the lowest one is shown — but it
 * says it failed instead of pretending the person is a viewer, and a confirmed session with no row is a
 * different sentence again: the account is not on this store.
 */
export function roleFromRead(rows: unknown, error: unknown): RoleState {
  if (error) {
    return { role: "viewer", status: "error", loading: false, message: "مش قادر أقرا صلاحيتك على المتجر ده — الداتابيز مارجّعتش الدور. جرّبي تحديث الصفحة." };
  }
  const list = Array.isArray(rows) ? rows : rows ? [rows] : [];
  if (list.length === 0) {
    return { role: "viewer", status: "no_rows", loading: false, message: "مفيش عضوية على المتجر ده للحساب ده — اطلبي من المالك يضيفك، وبعدها الصلاحية بتظهر لوحدها." };
  }
  return { role: roleOf(rows), status: "ready", loading: false, message: null };
}

/**
 * The role for whoever this browser is signed in as.
 *
 * `getSession()` reads the stored session and does not go to the network; `getUser()` does, and it answers
 * `null` for a moment after a signup or a reload while the session settles. Asking only the network one and
 * reading its `null` as «viewer» locked a brand-new owner out of her own store: `memberships` held her row
 * as `owner` the whole time.
 *
 * No user from either source is not an answer either — it is «not yet», and the caller keeps waiting for
 * the auth event instead of concluding anything.
 */
export async function roleForSession(input: {
  session: () => Promise<string | null>;
  whoami: () => Promise<string | null>;
  readMemberships: (uid: string) => Promise<{ rows?: unknown; error?: unknown }>;
}): Promise<RoleState> {
  const stored = await input.session();
  const uid = stored ?? (await input.whoami());
  if (!uid) return checkingState();
  const read = await input.readMemberships(uid);
  return roleFromRead(read.rows, read.error);
}

export function useTeamRole(workspaceId: string | null | undefined): {
  role: TeamRole;
  loading: boolean;
  status: RoleStatus;
  message: string | null;
  canManage: boolean;
  canEdit: boolean;
} {
  const [state, setState] = useState<RoleState>(() => initialRoleState());

  useEffect(() => {
    if (!workspaceId) {
      // The id is still resolving (cookie, first membership read). Hold «بنتأكد» and give it the same
      // window a missing session gets; only a wait that ends with nothing becomes «مفيش متجر».
      setState(checkingState());
      const wait = setTimeout(() => setState(noWorkspaceState()), SESSION_WAIT_MS);
      return () => clearTimeout(wait);
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const apply = (next: RoleState) => {
      if (alive) setState(next);
    };
    const sb = supabase();
    const readFor = async (uid: string) => {
      // `limit(1)` and a plain read, not `maybeSingle()`: a person can hold more than one membership row in
      // the same workspace (the one signup wrote, and the one creating a store wrote). `maybeSingle()` turns
      // that into an error, the error turns into «viewer», and an owner is locked out of her own catalogue
      // by a duplicate row she cannot see. The first row is the answer.
      // `deleted_at` كان ناقص: عضوية اتشالت كانت لسه بتدّي دورها. الفلتر التلاتي هو الحكم: المستخدم ده،
      // على المساحة دي، وعضويته لسه قايمة.
      const read = await sb
        .from("memberships")
        .select("role")
        .eq("workspace_id", workspaceId)
        .eq("user_id", uid)
        .is("deleted_at", null)
        .limit(1);
      apply(roleFromRead(read.data, read.error));
    };
    apply(checkingState());
    // The session can land after this screen renders (signup, a reload, a tab restored). When it does, the
    // role arrives from here — no reload, and no window in which the screen calls her a viewer.
    const subscription = sb.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id;
      if (!uid) return;
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
      void readFor(uid);
    });
    void (async () => {
      const answer = await roleForSession({
        session: async () => (await sb.auth.getSession()).data.session?.user?.id ?? null,
        whoami: async () => (await sb.auth.getUser()).data.user?.id ?? null,
        readMemberships: async (uid) => {
          const read = await sb.from("memberships").select("role").eq("workspace_id", workspaceId).eq("user_id", uid).limit(1);
          return { rows: read.data, error: read.error };
        },
      });
      if (answer.status !== "loading") {
        apply(answer);
        return;
      }
      // «Not yet» is not «no». Hold the checking state and let the auth event answer; only a wait that ends
      // with nothing becomes «no session».
      apply(answer);
      timer = setTimeout(() => apply(sessionMissingState()), SESSION_WAIT_MS);
    })();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      subscription.data.subscription.unsubscribe();
    };
  }, [workspaceId]);

  // A role that has not loaded yet is not permission. This used to read `role === null ? true`, which
  // made «لسه بيتحمّل» and «مفيش مستخدم» and «القراءة فشلت» all mean «تقدر تدير» — the one answer a
  // screen must never guess.
  //
  // Two answers, because the database has two: `is_workspace_owner()` guards the team and the
  // settings, and `is_workspace_editor()` — owner OR editor — guards the catalogue. Collapsing them
  // into one owner-only flag took the «تعديل المنتج» button away from every editor, which is a
  // permission the database grants and the screen was hiding.
  return {
    role: state.role,
    loading: state.loading,
    status: state.status,
    message: state.message,
    canManage: state.role === "owner",
    canEdit: state.role === "owner" || state.role === "editor",
  };
}
