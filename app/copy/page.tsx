"use client";
// The copies that were generated, as rows: what each one promises and which rule it broke.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { ProjectPicker } from "@/components/project-picker";
import { toArabicDigits } from "@/lib/text/digits";
import { supabase } from "@/lib/supabase";
import { sentence } from "@/lib/ui/messages";

type Row = { id: string; hook: string; body: string; cta: string; core_promise: string | null; violations: string[]; channel: string; created_at: string; framework?: string | null; angle?: string | null; hook_type?: string | null };

function Copies() {
  const [rows, setRows] = useState<Row[]>([]);
  const [count, setCount] = useState("10");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    // No id is not an error: it is the rail opening the screen. The picker below is the way in.
    if (!projectId) return;
    const { data, error: readError } = await supabase()
      .from("copy_drafts")
      .select("id,hook,body,cta,core_promise,violations,channel,created_at,framework,angle,hook_type")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (readError) { setError(readError.message); return; }
    setRows((data ?? []) as Row[]);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  async function generate() {
    const want = Math.max(1, Math.floor(Number(count) || 1));
    setBusy(true); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/copy", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId, count: want }) });
      const body = (await res.json()) as { ok?: boolean; code?: string; message?: string; requested?: number; generated?: number; failed?: number; duplicates_dropped?: number; remaining?: number; total_stored?: number | null; warnings?: string[] };
      if (!res.ok || !body.ok) { setError(sentence(body.code, body.message)); return; }
      const parts = [
        `طلبت ${body.requested}`,
        `اتولد ${body.generated}`,
        `مكرر اتشال ${body.duplicates_dropped ?? 0}`,
        `فشل ${body.failed ?? 0}`,
      ];
      if (body.remaining) parts.push(`الباقي ${body.remaining} — اضغط تاني`);
      if (body.total_stored != null) parts.push(`المخزون كله ${body.total_stored}`);
      if ((body.warnings ?? []).length) parts.push(`تحذيرات: ${(body.warnings ?? []).join(" · ")}`);
      setNote(parts.join(" · "));
      await load();
    } finally {
      setBusy(false);
    }
  }

  const clean = rows.filter((r) => (r.violations ?? []).length === 0).length;
  const promises = new Set(rows.map((r) => r.core_promise ?? ""));

  return (
    <Shell title="الكوبيز">
      {!projectId && <ProjectPicker basePath="/copy" title="الكوبيز" description="الكوبي بيتكتب لمشروع واحد. اختاري المشروع." />}
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="mb-4 border border-line px-3 py-2 text-xs">{toArabicDigits(note)}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          className="w-24 border border-line px-2 py-1 text-sm"
          inputMode="numeric"
          value={count}
          onChange={(e) => setCount(e.target.value.replace(/[^0-9]/g, ""))}
          aria-label="عدد الكوبيز"
        />
        <button onClick={generate} disabled={busy} className="btn btn-primary">{busy ? "بيولّد…" : "ولّد دفعة جديدة"}</button>
        <span className="text-xs text-muted">مفيش سقف — اكتب أي عدد، وكل كوبي بيتولد من جديد بزاوية وجمهور ونوع هوك مختلفين.</span>
      </div>
      <p className="mb-4 text-xs text-muted">{rows.length} كوبي · {clean} عدّوا كل الفحوص · {rows.length - clean} فيهم مخالفة · {promises.size === 1 ? "الـ" + rows.length + " على وعد واحد" : promises.size + " وعود مختلفة"}</p>
      <div className="space-y-2">
        {rows.map((row, i) => (
          <article key={row.id} className="border border-line px-3 py-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">
                #{rows.length - i} · {row.channel}
                {row.framework && <span className="text-xs text-muted"> · {row.framework} × {row.angle} × {row.hook_type}</span>}
              </h3>
              <span className="text-xs text-muted">{(row.violations ?? []).length === 0 ? "نضيف" : row.violations.join(" · ")}</span>
            </div>
            <p className="mt-1 text-sm font-semibold">{toArabicDigits(row.hook)}</p>
            <p className="mt-1 text-xs">{toArabicDigits(row.body)}</p>
            <p className="mt-1 text-xs font-semibold">{toArabicDigits(row.cta)}</p>
            {row.core_promise && <p className="mt-1 text-xs text-muted">الوعد: {toArabicDigits(row.core_promise)}</p>}
          </article>
        ))}
        {rows.length === 0 && <p className="text-xs text-muted">مفيش كوبيز متخزنة للمشروع ده.</p>}
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Copies /></AuthGuard>;
}
