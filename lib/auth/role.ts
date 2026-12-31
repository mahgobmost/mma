"use client";
// What this person may do in the store they have open.
//
// The database already refuses an «أوبريدر» who writes settings — it answers with a row-level security
// error. A screen that shows her the button anyway is a screen that teaches her to press things that
// fail. This reads her own team role once and answers the same question the database will.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type TeamRole = "owner" | "editor" | "viewer" | null;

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

export function useTeamRole(workspaceId: string | null | undefined): { role: TeamRole; loading: boolean; canManage: boolean; canEdit: boolean } {
  const [role, setRole] = useState<TeamRole>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!workspaceId) {
        // No workspace is not "everything is allowed": the role is the lowest one until one is open.
        if (alive) setRole("viewer");
        if (alive) setLoading(false);
        return;
      }
      const sb = supabase();
      const who = await sb.auth.getUser();
      const uid = who.data.user?.id;
      if (!uid) {
        if (alive) setRole("viewer");
        if (alive) setLoading(false);
        return;
      }
      // `limit(1)` and a plain read, not `maybeSingle()`: a person can hold more than one membership row in
      // the same workspace (the one signup wrote, and the one creating a store wrote). `maybeSingle()` turns
      // that into an error, the error turns into «viewer», and an owner is locked out of her own catalogue
      // by a duplicate row she cannot see. The first row is the answer.
      const read = await sb.from("memberships").select("role").eq("workspace_id", workspaceId).eq("user_id", uid).limit(1);
      if (!alive) return;
      // A read that failed is not an owner: it is a role nobody knows, and the lowest one is the only
      // safe answer. The database still decides; the screen simply stops offering what may be refused.
      if (read.error) setRole("viewer");
      else setRole(roleOf(read.data));
      setLoading(false);
    })();
    return () => {
      alive = false;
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
  return { role, loading, canManage: role === "owner", canEdit: role === "owner" || role === "editor" };
}
