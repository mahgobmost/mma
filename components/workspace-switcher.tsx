"use client";
// Which workspace the screens work in.
//
// The list comes from `memberships`, not from the `workspaces` table: the rows a policy returns for the
// table are not the rows a person belongs to, so a merchant in two shops saw one and the control — which
// only appears at two or more — never showed up at all. Her second shop was in the database and nowhere
// on the screen.
//
// One workspace is not a choice, so the control does not appear at all; two or more and the pick is
// remembered in the cookie every screen and every route already reads.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { chooseWorkspace, chosenWorkspace, listMyWorkspaces, pickerChoice, type MyWorkspace } from "@/lib/workspaces/active";

const ROLE_LABEL: Record<string, string> = { owner: "مالك", editor: "محرر", viewer: "مشاهد — قراءة بس" };

export function WorkspaceSwitcher() {
  const [rows, setRows] = useState<MyWorkspace[]>([]);
  const [active, setActive] = useState<string>("");
  // الكوكي بتشاور على مساحة مش على الحساب؟ الشاشة تقولها بدل ما تعرض مساحة تانية وتفضل ساكتة.
  const [known, setKnown] = useState(true);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const sb = supabase();
        const who = await sb.auth.getUser();
        const uid = who.data.user?.id ?? "";
        if (!uid) return;
        const { rows: list, error } = await listMyWorkspaces(sb as unknown as Parameters<typeof listMyWorkspaces>[0], uid);
        if (error) {
          // A failed read is not «you have one shop»: the control stays away and the rail says why, instead
          // of silently hiding the other shops.
          setNote("قايمة المساحات ماجاتش — جرّب تحديث الصفحة.");
          return;
        }
        setRows(list);
        const picked = pickerChoice(list, chosenWorkspace());
        setActive(picked.id ?? "");
        setKnown(picked.known);
      } catch {
        setNote("قايمة المساحات ماجاتش — جرّب تحديث الصفحة.");
      }
    })();
  }, []);

  // تاب تاني غيّر الكوكي؟ الليبل لازم يتبعها. `storage` مش بيتبعت للكوكي، فبنقراها عند الرجوع للتاب.
  useEffect(() => {
    const sync = () => {
      const chosen = chosenWorkspace();
      if (!chosen || chosen === active) return;
      const picked = pickerChoice(rows, chosen);
      setActive(picked.id ?? "");
      setKnown(picked.known);
    };
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, [rows, active]);

  if (note) return <p style={{ margin: 0, fontSize: 11.5, color: "rgba(255,255,255,.86)" }}>{note}</p>;
  if (rows.length < 2) return null;

  return (
    <label className="text-xs" style={{ color: "rgba(255,255,255,.86)", display: "grid", gap: 2 }}>
      <span className="sr-only">مساحة العمل</span>
      <select
        value={active}
        onChange={(event) => {
          const next = event.target.value;
          if (!next || next === active) return;
          chooseWorkspace(next);
          // A reload, not a re-render: every screen reads the workspace, and its role, when it mounts.
          // Carrying the old workspace's rows into the new one is the fault this avoids — one shop's
          // orders under another shop's name.
          window.location.reload();
        }}
        style={{ background: "rgba(255,255,255,.12)", color: "#fff", border: "1px solid rgba(255,255,255,.28)", borderRadius: 8, padding: "4px 8px" }}
      >
        {known ? null : (
          // مش خيار: بيقول الحقيقة بس. الكوكي بتشاور على مساحة مش على الحساب، والطلبات رايحة عليها.
          <option value="" disabled>
            المساحة المختارة مش على الحساب — اختار مساحة
          </option>
        )}
        {rows.map((row) => (
          <option key={row.id} value={row.id} style={{ color: "#111827" }}>
            {`${row.name} — ${ROLE_LABEL[row.role] ?? row.role}`}
          </option>
        ))}
      </select>
    </label>
  );
}
