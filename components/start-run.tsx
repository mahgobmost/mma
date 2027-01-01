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
import { runButtonState } from "@/lib/runs/button-state";
import { stopLine } from "@/lib/runs/stop-line";
import { CALL_RETRY_LIMIT, shouldRetryCall } from "@/lib/runs/call-retry";

export type StartRunState = { tone: "ok" | "error"; text: string } | null;

export function StartRun({ projectId, label = "ابدأ التشغيل", onDone }: { projectId: string; label?: string; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<StartRunState>(null);
  // تشغيل موقوف على الكوتة بيقعد محفوظ، والزرار لازم يقول «استئناف» — مش «ابدأ» اللي بيوحي إن الشغل
  // اللي خلص راح. الرقم من السيرفر، مش من ذاكرة الصفحة: الـreload مابيضيّعوش.
  const [paused, setPaused] = useState<{ done: number; stoppedAtStage: number; needsInput?: Array<{ field: string; label: string; why?: string }>; optionalFields?: Array<{ field: string; label: string; why?: string }> } | null>(null);
  // تشغيلة حية: الزرار بيقفل ويقول «شغال — المرحلة X من Y». `/plan` كانت بتقول «ابدأ التشغيل» وهي شغالة،
  // فالضغطة التانية بتبدأ تشغيلة على نفس المشروع — أو تترفض برسالة مالهاش لازمة.
  const [live, setLive] = useState<{ runId: string; done: number; planned: number; stageNo: number } | null>(null);
  // البوابة: التشغيل وقف لأن مرحلة طلبت حقل أساسي ناقص. الحقول بتتكتب هنا، مش في شاشة تانية — «روح للبراند
  // برين وارجع» بتخلي المستخدم يسيب التشغيل في نصه.
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const { data } = await supabase().auth.getSession();
        const token = data.session?.access_token ?? "";
        if (!token) return;
        const res = await fetch(`/api/runs/state?projectId=${encodeURIComponent(projectId)}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
        const body = (await res.json().catch(() => ({}))) as { ok?: boolean; paused?: { done: number; stoppedAtStage: number; needsInput?: Array<{ field: string; label: string; why?: string }>; optionalFields?: Array<{ field: string; label: string; why?: string }> } | null; stopped?: { agentKey: string; message: string; at?: string } | null; live?: { runId: string; done: number; planned: number; stageNo: number } | null };
        if (alive && body.ok && body.paused) setPaused(body.paused);
        if (alive && body.ok) setLive(body.live ?? null);
        // تشغيلة وقفت: السبب محفوظ في القاعدة، فالرسالة بتفضل على الشاشة بعد أي تحديث — مش بتضيع مع الرد.
        if (alive && body.ok && body.stopped?.message) setNote({ tone: "error", text: `التشغيل وقف عند ${body.stopped.agentKey}: ${body.stopped.message}` });
      } catch {
        /* الزرار بيفضل «ابدأ» — أسوأ من الاستئناف، وأحسن من زرار مقفول */
      }
    })();
    return () => {
      alive = false;
    };
  }, [projectId]);

  // الحالة الحية بتتقرا كل ١٥ ثانية: التشغيل بيكمّل من تاب تاني أو من جهاز تاني، والزرار مالهوش
  // يعرف إنه خلص غير من السيرفر.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      void (async () => {
        try {
          const { data } = await supabase().auth.getSession();
          const token = data.session?.access_token ?? "";
          if (!token) return;
          const res = await fetch(`/api/runs/state?projectId=${encodeURIComponent(projectId)}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
          const body = (await res.json().catch(() => ({}))) as { ok?: boolean; live?: { runId: string; done: number; planned: number; stageNo: number } | null; paused?: unknown };
          if (body.ok) setLive(body.live ?? null);
        } catch {
          /* الحالة القديمة أفضل من وميض زرار */
        }
      })();
    }, 15000);
    return () => clearInterval(timer);
  }, [live, projectId]);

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
      // مرحلة واحدة في الاستدعاء: السيرفر بيرجّع `more` لحد ما السلسلة تخلص، والواجهة بتنده اللي بعده.
      // كل استدعاء بيسجّل مرحلته في القاعدة قبل ما يرجّع، فاللي بعده بيكمّل من آخر مرحلة متسجّلة.
      let more = true;
      let last: { count?: number; more?: boolean; nextStageNo?: number; stagesPlanned?: number } = {};
      let rounds = 0;
      // رقم الرن اللي بنكمّله. كان متعرّف **جوه** الحلقة، فكل لفة بترجّعه فاضي: الاستدعاء التاني
      // بيتبعت من غير `runId`، السيرفر بيرد `run_in_progress`، الشاشة بتعمل `continue`، والرقم اللي
      // لسه متسجل بيضيع — ٤٠ لفة على نفس الرد، وبعدها «التشغيل خلص ١ مرحلة» وهي واقفة عند ٢ من ٢٠.
      let continueRunId = "";
      // ردود `run_in_progress` المتتالية بلا مرحلة جديدة = السلسلة واقفة. بعد ٥ محاولات بنقف ونقول،
      // بدل ما نلف على نفسنا ونسمّيها «خلص».
      let stalled = 0;
      while (more && rounds < 40) {
      rounds += 1;
      // سقف زمني للطلب: من غير كده لو السيرفر ماردش، `busy` بيفضل مرفوع والزرار «بيشغّل…» للأبد.
      // رد مش رد (503/1102 من Cloudflare) بيتعاد: الرن كان بيقف لوحده على أول انقطاع في الـWorker،
      // والمراحل اللي بعده ماتشتغلش — والمستخدم بيشوف «التشغيل وقف» على حاجة مكانت غلطته.
      let res = await fetch("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ projectId, runId: continueRunId || undefined }),
        signal: AbortSignal.timeout(120_000),
      });
      let parsed = (await res.clone().json().catch(() => ({}))) as { code?: unknown };
      for (let attempt = 0; attempt < CALL_RETRY_LIMIT && shouldRetryCall({ status: res.status, body: parsed }); attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
        res = await fetch("/api/runs", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
          body: JSON.stringify({ projectId, runId: continueRunId || undefined }),
          signal: AbortSignal.timeout(120_000),
        });
        parsed = (await res.clone().json().catch(() => ({}))) as { code?: unknown };
      }
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; runId?: string; count?: number; more?: boolean; nextStageNo?: number; stagesPlanned?: number; stoppedAtStage?: number; stagesDone?: number; code?: string; fields?: Array<{ field: string; label: string }>; optionalFields?: Array<{ field: string; label: string; why?: string }> };
      // التشغيلة الشغالة هي نفسها اللي بنكمّلها، مش تشغيل تاني: السيرفر بيرجّع رقمها، والاستدعاء الجاي
      // بيكمّلها من المرحلة اللي بعدها بدل ما يترفض.
      if (body.code === "run_in_progress" && body.runId) {
        // الرن الشغال هو نفسه اللي بنكمّله: بنعيد الاستدعاء برقمه بدل ما نعرض خطأ — وإلا كل تشغيلة
        // بتقف عند أول مرحلة، لأن الاستدعاء التاني بيلاقي الرن «شغال» فيترفض.
        stalled = body.runId === continueRunId ? stalled + 1 : 0;
        continueRunId = body.runId;
        if (stalled >= 5) {
          setNote({ tone: "error", text: `التشغيل واقف عند المرحلة ${body.nextStageNo ?? "؟"} — السيرفر بيرجّع نفس التشغيلة شغالة من غير ما تتقدّم. جرّب تاني، ولو اتكرر ابعتلي رقم التشغيل ${body.runId}.` });
          return;
        }
        continue;
      }
      // رقم التشغيلة بيفضل معانا بين الاستدعاءات. مسحه كان بيخلي النداء اللي بعده يبدأ **تشغيلة جديدة**
      // — وده اللي كان بيعمل رن تاني كل ما رن يخلص، والكوتة بتتصرف على شغل محدش طلبه. النداء بيكمّل
      // نفس التشغيلة، والرقم بيتنقل من الرد نفسه مش من ذاكرة الصفحة.
      continueRunId = body.runId || continueRunId;
      if (!res.ok || body.ok !== true) {
        // الرسالة والمرحلة ورقم التشغيل من الرد نفسه: «وقف» من غير مكان ولا رقم بتسيب اللي بيشوف
        // الشاشة يدوّر — وده اللي كان بيخلي «بدأ» تكفي في نظر الشاشة.
        setNote({ tone: "error", text: stopLine({ message: body.message, runId: body.runId, stoppedAtStage: body.stoppedAtStage, stagesPlanned: body.stagesPlanned, stagesDone: body.stagesDone }) });
        // البوابة بترجّع الحقول في نفس الرد: الشاشة بتعرضها فورًا بدل ما تحتاج تحديث.
        if (body.fields?.length) {
          setPaused((current) => ({
            done: current?.done ?? 0,
            stoppedAtStage: current?.stoppedAtStage ?? 1,
            needsInput: body.fields,
            optionalFields: body.optionalFields ?? [],
          }));
        }
        return;
      }
      last = body;
      more = body.more === true;
      if (more) {
        setNote({ tone: "ok", text: `شغال — المرحلة ${body.nextStageNo ?? 0} من ${body.stagesPlanned ?? 0}.` });
      }
      }
      // «خلص» بتتقال لما السلسلة تخلص فعلًا، مش لما الحلقة تقف. الحلقة بتقف كمان لما تعدّي ٤٠ لفة
      // أو لما مرحلة توقف — والاتنين مش نجاح.
      const done = last.count ?? 0;
      const planned = last.stagesPlanned ?? 0;
      if (last.more === true || (planned > 0 && done < planned)) {
        setNote({ tone: "error", text: `التشغيل وقف بعد ${done}${planned ? ` من ${planned}` : ""} مرحلة — مش خلص. المخرجات اللي وصلت على «المخرجات»، والاستئناف بيكمّل من اللي بعده.` });
      } else {
        setNote({ tone: "ok", text: `التشغيل خلص ${done} مرحلة — المخرجات بقت على «المخرجات».` });
      }
      onDone?.();
    } catch (caught) {
      setNote({ tone: "error", text: humanWriteError(caught, "التشغيل مابدأش — جرّب تاني.") });
    } finally {
      setBusy(false);
    }
  }

  const needs = paused?.needsInput ?? [];
  const optional = paused?.optionalFields ?? [];

  /**
   * بيكتب الحقول اللي المستخدم ملاها، وبعدين يكمّل. أي كتابة بترجع خطأ بتوقف الحفظ كله وبتقول رسالة القاعدة،
   * لأن «كمّل» على حقل ماتكتبش بيرجّع نفس الوقفة وكأن مفيش حاجة اتغيرت.
   */
  async function saveAndContinue() {
    setSaving(true);
    setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      if (!token) {
        setNote({ tone: "error", text: "الجلسة انتهت — سجّل دخول تاني." });
        return;
      }
      // كل حقل ملاه المستخدم بيتكتب — الشرط والاختياري، عشان «احفظ» مايرميش اللي كتبه في الاختياري.
      for (const need of [...needs, ...optional]) {
        const value = (answers[need.field] ?? "").trim();
        if (!value) continue;
        const at = need.field.indexOf(".");
        const section = need.field.slice(0, at);
        const key = need.field.slice(at + 1);
        const { error: writeError } = await supabase().rpc("bb_write", {
          p_project: projectId,
          p_section: section,
          p_field: key,
          p_item: "default",
          p_value: value,
          p_tag: "FACT",
          p_source: "كتبتها بنفسي في شاشة التشغيل",
          p_confidence: "high",
          p_reason: "حقل أساسي طلبته المرحلة قبل ما تكمّل",
          p_author: "user",
        });
        if (writeError) {
          setNote({ tone: "error", text: humanWriteError(writeError, `«${need.label}» ماتكتبش — جرّب تاني.`) });
          return;
        }
      }
      setAnswers({});
      await start();
    } finally {
      setSaving(false);
    }
  }

  const button = runButtonState({ live, paused: paused ? { done: paused.done, stoppedAtStage: paused.stoppedAtStage } : null, busy, label });

  return (
    <div style={{ display: "grid", gap: 8, justifyItems: "start" }}>
      {needs.length > 0 ? (
        <div style={{ display: "grid", gap: 8, padding: "10px 12px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", maxWidth: 460 }}>
          <strong style={{ fontSize: "var(--text-14)" }}>{`التشغيل وقف: محتاج ${needs.map((need) => need.label).join(" و")}`}</strong>
          <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>املأ اللي تعرفه وكمّل من نفس المرحلة.</span>
          {needs.map((need) => (
            <label key={need.field} style={{ display: "grid", gap: 4, fontSize: "var(--text-13)" }}>
              {need.label}
              {need.why ? <span style={{ color: "var(--text-secondary)", fontSize: "var(--text-12)" }}>{need.why}</span> : null}
              <input
                value={answers[need.field] ?? ""}
                onChange={(event) => setAnswers((current) => ({ ...current, [need.field]: event.target.value }))}
                style={{ fontFamily: "inherit", fontSize: "var(--text-13)", padding: "6px 10px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-page)", color: "var(--text-primary)" }}
              />
            </label>
          ))}
          {optional.length > 0 ? (
            <details style={{ fontSize: "var(--text-13)" }}>
              <summary style={{ cursor: "pointer", color: "var(--text-secondary)" }}>{`بيحسّن النتيجة (${optional.length} حقل، مش شرط)`}</summary>
              <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                {optional.map((need) => (
                  <label key={need.field} style={{ display: "grid", gap: 2 }}>
                    {need.label}
                    {need.why ? <span style={{ color: "var(--text-muted)", fontSize: "var(--text-12)" }}>{need.why}</span> : null}
                    <input
                      value={answers[need.field] ?? ""}
                      onChange={(event) => setAnswers((current) => ({ ...current, [need.field]: event.target.value }))}
                      style={{ fontFamily: "inherit", fontSize: "var(--text-13)", padding: "6px 10px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-page)", color: "var(--text-primary)" }}
                    />
                  </label>
                ))}
              </div>
            </details>
          ) : null}
          <Button
            kind="secondary"
            loading={saving}
            disabled={saving || Object.values(answers).every((value) => !value.trim())}
            data-why={Object.values(answers).every((value) => !value.trim()) ? "اكتب حقل واحد على الأقل عشان تكمّل" : undefined}
            onClick={() => void saveAndContinue()}
          >
            احفظ وكمّل
          </Button>
        </div>
      ) : null}
      <Button
        onClick={() => void start()}
        loading={busy}
        disabled={button.disabled}
        data-why={button.why}
      >
        {button.text}
      </Button>
      {button.status ? (
        <span role="status" style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
          {button.status}
        </span>
      ) : null}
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
