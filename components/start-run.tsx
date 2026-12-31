"use client";
// «ابدأ التشغيل» — one button, one behaviour, on every screen that needs a run.
//
// The product promised a run and had no door: `/report` said «مفيش مراحل على المشروع — ابدأ تشغيل الأول» and
// no screen in the app could start one. The button lives here once so the plan screen and the report screen
// cannot drift into two different answers.
//
// It never lies: the server's own sentence is what the person reads, and every refusal (no approved plan, a
// run already going, an empty brain, a spent ceiling) is a sentence that names the next step.
import { useState } from "react";
import { Button } from "./ui/kit";
import { supabase } from "@/lib/supabase";
import { humanWriteError } from "@/lib/ui/error-text";

export type StartRunState = { tone: "ok" | "error"; text: string } | null;

export function StartRun({ projectId, label = "ابدأ التشغيل", onDone }: { projectId: string; label?: string; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<StartRunState>(null);

  async function start() {
    setBusy(true);
    setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      if (!token) {
        setNote({ tone: "error", text: "الجلسة انتهت — سجّل دخول تاني." });
        return;
      }
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ projectId }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; count?: number };
      if (!res.ok || body.ok !== true) {
        setNote({ tone: "error", text: body.message ?? "التشغيل مابدأش — جرّب تاني." });
        return;
      }
      setNote({ tone: "ok", text: `التشغيل خلص ${body.count ?? 0} مرحلة — المخرجات بقت على «المخرجات».` });
      onDone?.();
    } catch (caught) {
      setNote({ tone: "error", text: humanWriteError(caught, "التشغيل مابدأش — جرّب تاني.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 8, justifyItems: "start" }}>
      <Button onClick={() => void start()} loading={busy}>{busy ? "بيشغّل…" : label}</Button>
      {note ? (
        <p
          role={note.tone === "error" ? "alert" : "status"}
          style={{
            margin: 0,
            fontSize: "var(--text-13)",
            padding: "8px 10px",
            borderRadius: "var(--radius-field)",
            border: `1px solid ${note.tone === "ok" ? "var(--success-line)" : "var(--error-line)"}`,
            background: note.tone === "ok" ? "var(--success-soft)" : "var(--error-soft)",
            color: "var(--text-primary)",
          }}
        >
          {note.text}
        </p>
      ) : null}
    </div>
  );
}
