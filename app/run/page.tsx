"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { requiresApprovalAfter } from "@/lib/runs/state-machine";

type Project = { id: string; product_name: string; country: string; status: string };
type Run = { id: string; mode: string; status: string; started_at: string | null; finished_at: string | null; cost_usd: number; created_at: string };
type Stage = { id: string; stage_no: number; agent_key: string; status: string; score: number | null; rounds: number; started_at: string | null; finished_at: string | null };

const RUN_STATUS: Record<string, string> = {
  queued: "في الطابور",
  running: "بيشتغل",
  paused_approval: "مستني موافقة",
  failed: "فشل",
  done: "خلص",
  canceled: "اتلغى",
};

const STAGE_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "مستني", cls: "text-muted" },
  running: { label: "بيشتغل", cls: "border-accent/40 text-accent" },
  done: { label: "خلص", cls: "border-accent/40 text-accent" },
  stale: { label: "قديم (محتاج إعادة)", cls: "border-amber-300 text-amber-700 dark:border-amber-900 dark:text-amber-300" },
  rejected: { label: "مرفوض", cls: "border-red-300 text-red-600 dark:border-red-900 dark:text-red-400" },
  flagged: { label: "معلّم للمراجعة", cls: "border-amber-300 text-amber-700 dark:border-amber-900 dark:text-amber-300" },
};

function Runs() {
  const params = useSearchParams();
  const projectId = params.get("id") ?? "";
  const [project, setProject] = useState<Project | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notApplied, setNotApplied] = useState(false);

  const load = useCallback(async () => {
    if (!projectId) { setLoading(false); return; }
    const sb = supabase();
    setLoading(true);
    const pRes = await sb.from("projects").select("id,product_name,country,status").eq("id", projectId).maybeSingle();
    setProject((pRes.data as Project) ?? null);

    const rRes = await sb.from("runs").select("id,mode,status,started_at,finished_at,cost_usd,created_at")
      .eq("project_id", projectId).is("deleted_at", null).order("created_at", { ascending: false }).limit(1);

    if (rRes.error) {
      // The run tables arrive with migration 0008. Until it is applied this page
      // must say so plainly instead of showing a database error.
      if (/does not exist|schema cache|relation/i.test(rRes.error.message)) setNotApplied(true);
      else setError(rRes.error.message);
      setLoading(false);
      return;
    }
    setNotApplied(false);
    const latest = ((rRes.data ?? []) as Run[])[0] ?? null;
    setRun(latest);
    if (latest) {
      const sRes = await sb.from("run_stages").select("id,stage_no,agent_key,status,score,rounds,started_at,finished_at")
        .eq("run_id", latest.id).order("stage_no");
      if (sRes.error) setError(sRes.error.message);
      setStages((sRes.data ?? []) as Stage[]);
    } else {
      setStages([]);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  // Where the gate sits comes from the run itself: the run pauses there, so the
  // database says it, not a constant. Nothing here knows if the roster has 12 or 23.
  const awaitingGate = run?.status === "paused_approval";
  const lastDone = stages.filter((s) => s.status === "done").reduce<number | null>((acc, s) => (acc === null || s.stage_no > acc ? s.stage_no : acc), null);
  const gateStageNo = awaitingGate && lastDone !== null && requiresApprovalAfter(lastDone, lastDone) ? lastDone : null;

  return (
    <Shell title={project ? `تشغيل — ${project.product_name}` : "تشغيل"}>
      {error && <p className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

      {notApplied && (
        <div className="card mb-4 border-amber-300 p-4 dark:border-amber-900">
          <h2 className="text-sm font-semibold text-amber-800 dark:text-amber-300">جداول التشغيل لسه ما اتطبقتش على القاعدة</h2>
          <p className="mt-1 text-xs text-muted">
            الشاشة دي بتقرا من <code>runs</code> و<code>run_stages</code> اللي بيجيبهم ميجريشن <code>0008_agents_runs</code>.
            الميجريشن مكتوب وجاهز في الريبو، ومستني التطبيق — عشان كده مفيش تشغيل حقيقي هنا لسه، ومش هعرض حالة وهمية.
          </p>
          <Link href={`/project/?id=${projectId}`} className="btn btn-ghost mt-3">رجوع للبراند برين</Link>
        </div>
      )}

      {!notApplied && !loading && !run && (
        <div className="rounded-2xl border border-dashed border-line bg-white/60 px-6 py-10 text-center dark:bg-surface/40">
          <p className="text-sm font-semibold">مفيش تشغيل لسه على المشروع ده</p>
          <p className="mt-1 text-xs text-muted">التشغيل الكامل بيمشي على الوكلاء بالترتيب من البراند برين، وبيفضل واقف بعد التموضع لحد موافقتك.</p>
        </div>
      )}

      {run && (
        <>
          <div className="card mb-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-muted">آخر تشغيل · {run.mode === "full" ? "كامل" : run.mode === "single_stage" ? "مرحلة واحدة" : "أصل"}</div>
                <div className="mt-1 text-sm font-semibold">{RUN_STATUS[run.status] ?? run.status}</div>
              </div>
              <div className="text-xs text-muted">
                {run.started_at ? `بدأ ${new Date(run.started_at).toLocaleString("ar-EG")}` : "لسه ما بدأش"}
                {run.cost_usd ? ` · تكلفة ${run.cost_usd}$` : ""}
              </div>
            </div>
          </div>

          {awaitingGate && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <span>التموضع خلص. مفيش مرحلة بعده هتشتغل قبل موافقتك.</span>
              <Link href="/approvals/" className="btn btn-primary">افتح بوابة الموافقة</Link>
            </div>
          )}

          <section>
            <h2 className="mb-3">المراحل</h2>
            <ul className="card divide-y divide-line">
              {stages.map((s) => {
                const st = STAGE_STATUS[s.status] ?? { label: s.status, cls: "text-muted" };
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                    <span className="w-6 text-xs text-muted tabular-nums">{s.stage_no}</span>
                    <span className="font-medium">{s.agent_key}</span>
                    <span className={`chip text-[11px] ${st.cls}`}>{st.label}</span>
                    {s.score !== null && <span className="text-xs text-muted">تقييم {s.score}/10</span>}
                    {s.rounds > 0 && <span className="text-xs text-muted">جولات {s.rounds}</span>}
                    {gateStageNo !== null && s.stage_no === gateStageNo && <span className="text-[11px] text-muted">· بوابة الموافقة</span>}
                  </li>
                );
              })}
              {stages.length === 0 && <li className="px-4 py-3 text-sm text-muted">التشغيل ده مفيش له مراحل مسجلة لسه.</li>}
            </ul>
          </section>
        </>
      )}

      {!notApplied && loading && <p className="text-sm text-muted">بيتحمّل…</p>}
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Suspense fallback={<p className="p-6 text-sm text-muted">بيتحمّل…</p>}><Runs /></Suspense></AuthGuard>;
}
