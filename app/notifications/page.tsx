"use client";
// What happened while nobody was looking: a stage that failed, an approval that waits.
//
// The writer already records these rows from the run route. This is the other half — a page a
// person can open on their phone — and the only action it needs is «read».
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { PushToggle } from "@/components/push-toggle";

type Notification = {
  id: string;
  event: string;
  title: string;
  body: string | null;
  status: string;
  created_at: string;
};

const EVENT_LABEL: Record<string, string> = {
  research_complete: "بحث خلص",
  qa_failed: "مرحلة اترفضت",
  approval_needed: "مستني اعتمادك",
  budget_warning: "تحذير ميزانية",
  performance_drop: "الأداء نزل",
  optimization_ready: "تحسين جاهز",
  run_finished: "تشغيل خلص",
  run_failed: "تشغيل وقف",
};

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ar-EG", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function Feed() {
  const [rows, setRows] = useState<Notification[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    // The session lives in localStorage and comes back asynchronously. Reading before it lands makes
    // the query anonymous, and row-level security answers an anonymous reader with an empty list and
    // no error — a feed that looks empty rather than a feed that failed. So wait for the session, and
    // treat "no session" as the one thing it is: not signed in yet.
    const { data: session } = await sb.auth.getSession();
    if (!session.session) {
      setError("لسه محتاجين تسجيل الدخول عشان نعرض الإشعارات.");
      return;
    }
    setError(null);
    const { data, error: readError } = await sb
      .from("notifications")
      .select("id,event,title,body,status,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (readError) setError(readError.message);
    else setRows((data ?? []) as Notification[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function markRead(id: string) {
    setBusy(id);
    const sb = supabase();
    const { error: writeError } = await sb.from("notifications").update({ status: "read", read_at: new Date().toISOString() }).eq("id", id);
    if (writeError) setError(writeError.message);
    else setRows((current) => current.map((row) => (row.id === id ? { ...row, status: "read" } : row)));
    setBusy(null);
  }

  const unread = rows.filter((row) => row.status !== "read").length;

  return (
    <Shell title="الإشعارات">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      <PushToggle />
      <p className="mb-3 text-xs text-muted">{rows.length} إشعار · {unread} مش مقروء</p>
      {rows.length === 0 && <p className="text-sm text-muted">مفيش إشعارات لسه. أول ما مرحلة تتوقف أو تستنى اعتمادك هتلاقيها هنا.</p>}
      <div className="space-y-3">
        {rows.map((row) => (
          <article key={row.id} className="border border-line p-3" data-unread={row.status !== "read" ? "true" : "false"}>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">{row.title}</h2>
              <span className="text-xs text-muted">{when(row.created_at)} · {EVENT_LABEL[row.event] ?? row.event}</span>
            </div>
            {row.body && <p className="mb-2 text-sm">{row.body}</p>}
            {row.status !== "read" ? (
              <button onClick={() => markRead(row.id)} disabled={busy !== null} className="btn btn-quiet">علّمه كمقروء</button>
            ) : (
              <span className="text-xs text-muted">مقروء</span>
            )}
          </article>
        ))}
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Feed /></AuthGuard>;
}
