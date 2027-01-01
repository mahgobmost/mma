"use client";
// The report as a page with its own address.
//
// The brief used to exist only inside the run screen: «طلّع التقرير» built it in the browser
// and opened a blob: tab that dies after a minute, so there was nothing to send anyone. Here
// the same document is served at a stable URL that opens on a phone and can be printed.
//
// The id in the link is the project. A run id is accepted too: the API always builds the
// project's latest run, so a link copied from the run screen keeps working after a rerun.
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { supabase } from "@/lib/supabase";
import { ProjectPicker } from "@/components/project-picker";
import { Shell } from "@/components/shell";
import { PageHeader } from "@/components/ui/kit";
import { StartRun } from "@/components/start-run";
import { showsRunBox } from "@/lib/runs/report-door";
import { humanError } from "@/lib/ui/error-text";
import { PAGE_LABELS } from "@/lib/nav";

function ReportView() {
  const params = useSearchParams();
  const rawId = params.get("id") ?? params.get("project") ?? params.get("run") ?? "";
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Whether the report is still on its way. Without this, a report that came back empty looked exactly
  // like one that was still loading: a bare toolbar, a dead print button, and «بيتحمّل…» for ever.
  const [loading, setLoading] = useState(Boolean(rawId));
  const [projectId, setProjectId] = useState(rawId);
  const frame = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    // No id is not an error: it is the rail opening the screen. The picker below is the way in.
    if (!rawId) return;
    let alive = true;
    (async () => {
      const sb = supabase();
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        if (alive) {
          setError("لازم تسجل دخول الأول.");
          setLoading(false);
        }
        return;
      }
      const load = async (id: string) =>
        fetch(`/api/report?project=${encodeURIComponent(id)}`, { headers: { authorization: `Bearer ${token}` } });

      let res = await load(rawId);
      // A run id in the link: find the project it belongs to and build that project's report.
      if (res.status === 404) {
        const run = await sb.from("runs").select("project_id").eq("id", rawId).is("deleted_at", null).maybeSingle();
        // A failed read here used to fall through to "the report did not come out", which reads like a
        // missing report. It is a read that failed, and it says so.
        if (run.error) {
          if (alive) setError(humanError(run.error, "مقدرناش نقرا الرن ده."));
          return;
        }
        const found = (run.data as { project_id?: string } | null)?.project_id;
        if (found) {
          if (alive) setProjectId(found);
          res = await load(found);
        }
      }
      const text = await res.text();
      if (!alive) return;
      if (!res.ok) {
        if (alive) setLoading(false);
        let message = "التقرير مطلعش.";
        try {
          const parsed = JSON.parse(text) as { message?: string };
          if (parsed.message) message = parsed.message;
        } catch {
          /* the body was not our JSON; the generic line stands */
        }
        setError(message);
        return;
      }
      setHtml(text);
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [rawId]);

  if (!rawId) {
    // The rail opens this screen with no project on the link. A picker is the way in; the old line
    // («اللينك ناقص») read like a bug and led nowhere.
    // Inside the shell, like every other picker: the page used to render bare, with an empty <main>
    // and a card floating outside the rail and the header.
    return (
      <Shell title={PAGE_LABELS["/report"] ?? ""}>
        <PageHeader
          eyebrow="النمو"
          // The header takes the same name as the tab; a second literal is how a screen ends up with
          // two names, which is what the guard caught here and on /ceo.
          title={PAGE_LABELS["/report"] ?? ""}
          description="كل الأرقام في مكان واحد: تقرير المشروع، والمبيعات، والمخزون، والدفع عند الاستلام، والنظرة الحية."
          actions={
            <>
              <Link href="/reports/sales" className="kit-btn">المبيعات</Link>
              <Link href="/reports/inventory" className="kit-btn">المخزون</Link>
              <Link href="/cod" className="kit-btn">الدفع عند الاستلام</Link>
              <Link href="/bi" className="kit-btn">النظرة الحية</Link>
            </>
          }
        />
        <ProjectPicker basePath="/report" title="اختاري المشروع" description="التقرير بيتطلع لمشروع واحد. اختاري المشروع." />
      </Shell>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
        <div className="flex items-center gap-3">
          <Link href={`/outputs/?id=${projectId}`} className="text-sm text-muted">رجوع للمخرجات</Link>
          <Link href={`/project/?id=${projectId}`} className="text-sm text-muted">المشروع</Link>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => frame.current?.contentWindow?.print()} disabled={!html} className="btn btn-quiet">طباعة / حفظ PDF</button>
        </div>
      </div>
      {error && <p className="m-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {!error && !html && loading ? <p className="p-6 text-sm text-muted">بيتحمّل…</p> : null}
      {showsRunBox({ error, html, loading }) ? (
        <div className="m-4 grid gap-2 border px-4 py-3 text-sm" style={{ borderColor: "var(--border-hair)", borderRadius: "var(--radius-card)", background: "var(--surface-card)", color: "var(--text-secondary)" }}>
          <strong style={{ color: "var(--text-primary)" }}>مفيش تقرير للمشروع ده لسه</strong>
          <span>التقرير بيتكتب بعد ما مرحلة تخلص. التشغيل بيبدأ من الخطة المعتمدة — والزرار تحت بيعمل ده دلوقتي.</span>
          {/* A message that asks for an action carries the action. «شغّلي المرحلة» with nothing to press was
              the dead end this screen ended on. */}
          <StartRun projectId={projectId} onDone={() => window.location.reload()} />
          <Link href={`/plan?id=${projectId}`} className="btn btn-quiet" style={{ justifySelf: "start", textDecoration: "none" }}>افتحي الخطة</Link>
        </div>
      ) : null}
      {html && (
        <iframe
          ref={frame}
          title="تقرير المشروع"
          srcDoc={html}
          className="w-full flex-1"
          style={{ minHeight: "calc(100vh - 48px)", border: "0" }}
        />
      )}
    </div>
  );
}

export default function Page() {
  return <AuthGuard><Suspense fallback={<p className="p-6 text-sm text-muted">بيتحمّل…</p>}><ReportView /></Suspense></AuthGuard>;
}
