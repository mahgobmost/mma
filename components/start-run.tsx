"use client";
// «ابدأ التشغيل» — one button, one behaviour, on every screen that needs a run.
//
// The product promised a run and had no door: `/report` said «مفيش مراحل على المشروع — ابدأ تشغيل الأول» and
// no screen in the app could start one. The button lives here once so the plan screen and the report screen
// cannot drift into two different answers.
//
// It never lies: the server's own sentence is what the person reads, and every refusal (no approved plan, a
// run already going, an empty brain, a spent ceiling) is a sentence that names the next step.
import { useEffect, useState } from "react";
import { Button } from "./ui/kit";
import { supabase } from "@/lib/supabase";
import { humanWriteError } from "@/lib/ui/error-text";

export type StartRunState = { tone: "ok" | "error"; text: string } | null;

export function StartRun({ projectId, label = "ابدأ التشغيل", onDone }: { projectId: string; label?: string; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<StartRunState>(null);
  // تشغيل موقوف على الكوتة بيقعد محفوظ، والزرار لازم يقول «استئناف» — مش «ابدأ» اللي بيوحي إن الشغل
  // اللي خلص راح. الرقم من السيرفر، مش من ذاكرة الصفحة: الـreload مابيضيّعوش.
  const [paused, setPaused] = useState<{ done: number; stoppedAtStage: number } | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const { data } = await supabase().auth.getSession();
        const token = data.session?.access_token ?? "";
        if (!token) return;
        const res = await fetch(`/api/runs/state?projectId=${encodeURIComponent(projectId)}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
        const body = (await res.json().catch(() => ({}))) as { ok?: boolean; paused?: { done: number; stoppedAtStage: number } | null };
        if (alive && body.ok && body.paused) setPaused(body.paused);
      } catch {
        /* الزرار بيفضل «ابدأ» — أسوأ من الاستئناف، وأحسن من زرار مقفول */
      }
    })();
    return () => {
      alive = false;
    };
  }, [projectId]);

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
      <Button onClick={() => void start()} loading={busy}>
        {busy ? "بيشغّل…" : paused ? `استئناف من المرحلة ${paused.stoppedAtStage}` : label}
      </Button>
      {paused && !busy ? (
        <span role="status" style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
          {`فيه تشغيل موقوف خلّص ${paused.done} مرحلة — الاستئناف بيكمّل من اللي بعده، مش من الأول.`}
        </span>
      ) : null}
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
