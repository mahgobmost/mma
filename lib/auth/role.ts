"use client";
// What this person may do in the store they have open.
//
// The database already refuses an «أوبريدر» who writes settings — it answers with a row-level security
// error. A screen that shows her the button anyway is a screen that teaches her to press things that
// fail. This reads her own team role once and answers the same question the database will.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type TeamRole = "manager" | "updater" | null;

export function useTeamRole(workspaceId: string | null | undefined): { role: TeamRole; loading: boolean; canManage: boolean } {
  const [role, setRole] = useState<TeamRole>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!workspaceId) {
        setLoading(false);
        return;
      }
      const sb = supabase();
      const who = await sb.auth.getUser();
      const uid = who.data.user?.id;
      if (!uid) {
        if (alive) setLoading(false);
        return;
      }
      const read = await sb.from("memberships").select("team_role").eq("workspace_id", workspaceId).eq("user_id", uid).maybeSingle();
      if (!alive) return;
      setRole(((read.data as { team_role?: string | null } | null)?.team_role as TeamRole) ?? "updater");
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [workspaceId]);
  // A role that has not loaded yet is not permission: the buttons stay as they were, and the database
  // is still the one that decides.
  return { role, loading, canManage: role === null ? true : role === "manager" };
}
