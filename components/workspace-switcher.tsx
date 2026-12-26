"use client";
// Which workspace the screens work in. One workspace is not a choice, so the control does not appear
// at all; two or more and the pick is remembered and every screen reads it.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { chooseWorkspace, chosenWorkspace, listWorkspaces, pickActive, type WorkspaceRow } from "@/lib/workspaces/active";

export function WorkspaceSwitcher() {
  const [rows, setRows] = useState<WorkspaceRow[]>([]);
  const [active, setActive] = useState<string>("");

  useEffect(() => {
    void (async () => {
      const { rows: list } = await listWorkspaces(supabase() as unknown as Parameters<typeof listWorkspaces>[0]);
      setRows(list);
      setActive(pickActive(list, chosenWorkspace()) ?? "");
    })();
  }, []);

  if (rows.length < 2) return null;

  return (
    <label className="text-xs" style={{ color: "rgba(255,255,255,.86)" }}>
      <span className="sr-only">مساحة العمل</span>
      <select
        value={active}
        onChange={(event) => {
          chooseWorkspace(event.target.value);
          // A reload, not a re-render: every screen reads the workspace when it mounts.
          window.location.reload();
        }}
        style={{ background: "rgba(255,255,255,.12)", color: "#fff", border: "1px solid rgba(255,255,255,.28)", borderRadius: 8, padding: "4px 8px" }}
      >
        {rows.map((row) => (
          <option key={String(row.id)} value={String(row.id)} style={{ color: "#111827" }}>
            {row.name ?? String(row.id).slice(0, 8)}
          </option>
        ))}
      </select>
    </label>
  );
}
