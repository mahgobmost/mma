"use client";
// What this person may do in the store they have open.
//
// The database already refuses an «أوبريدر» who writes settings — it answers with a row-level security
// error. A screen that shows her the button anyway is a screen that teaches her to press things that
// fail. This reads her own team role once and answers the same question the database will.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type TeamRole = "owner" | "editor" | "viewer" | null;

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
      const read = await sb.from("memberships").select("role").eq("workspace_id", workspaceId).eq("user_id", uid).maybeSingle();
      if (!alive) return;
      // A read that failed is not an owner: it is a role nobody knows, and the lowest one is the only
      // safe answer. The database still decides; the screen simply stops offering what may be refused.
      if (read.error) setRole("viewer");
      else setRole(((read.data as { role?: string | null } | null)?.role as TeamRole) ?? "viewer");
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
