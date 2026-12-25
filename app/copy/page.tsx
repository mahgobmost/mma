"use client";
// The copies that were generated, as rows: what each one promises and which rule it broke.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { toArabicDigits } from "@/lib/text/digits";
import { supabase } from "@/lib/supabase";

type Row = { id: string; hook: string; body: string; cta: string; core_promise: string | null; violations: string[]; channel: string; created_at: string };

function Copies() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    if (!projectId) { setError("اللينك ناقص — لازم يكون فيه ?id=<المشروع>."); return; }
    const { data, error: readError } = await supabase()
      .from("copy_drafts")
      .select("id,hook,body,cta,core_promise,violations,channel,created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (readError) { setError(readError.message); return; }
    setRows((data ?? []) as Row[]);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const clean = rows.filter((r) => (r.violations ?? []).length === 0).length;
  const promises = new Set(rows.map((r) => r.core_promise ?? ""));

  return (
    <Shell title="الكوبيز">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      <p className="mb-4 text-xs text-muted">{rows.length} كوبي · {clean} عدّوا كل الفحوص · {rows.length - clean} فيهم مخالفة · {promises.size === 1 ? "الـ" + rows.length + " على وعد واحد" : promises.size + " وعود مختلفة"}</p>
      <div className="space-y-2">
        {rows.map((row, i) => (
          <article key={row.id} className="border border-line px-3 py-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">#{rows.length - i} · {row.channel}</h3>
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
