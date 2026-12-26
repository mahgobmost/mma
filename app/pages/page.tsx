"use client";
// The pages desk: every page that is out in the world, and whether its order form still works.
//
// A published page carries its own finished HTML, so a page built before a fix keeps the old form
// until it is rebuilt. This screen says which pages those are, and rebuilds them from what they
// already store — the words stay, the machinery moves.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { toArabicDigits } from "@/lib/text/digits";

type Row = {
  id: string;
  project_id: string | null;
  headline: string | null;
  campaign_promise: string | null;
  body: { html?: string; slots?: Record<string, string>; backup?: { at?: string } | null } | null;
  created_at: string;
};

// The marker the current form carries. Its absence is what makes an order fail with "no price".
const CURRENT_FORM = "bundlePrice";

function Pages() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    // The session comes back asynchronously; a read before it lands is an anonymous read, and
    // row-level security answers that with an empty list rather than an error.
    const { data: session } = await sb.auth.getSession();
    if (!session.session) { setError("لازم تسجل دخول الأول."); setLoading(false); return; }
    const { data, error: readError } = await sb
      .from("landing_pages")
      .select("id,project_id,headline,campaign_promise,body,created_at")
      .order("created_at", { ascending: false })
      .limit(300);
    setLoading(false);
    if (readError) { setError(readError.message); return; }
    setError(null);
    setRows(((data ?? []) as Row[]).filter((row) => row.body?.html));
  }, []);

  useEffect(() => { void load(); }, [load]);

  const stale = useMemo(() => rows.filter((row) => !(row.body?.html ?? "").includes(CURRENT_FORM)), [rows]);

  // The way back. A republish keeps the page it replaced, and this puts that page back.
  async function restore(ids: string[]) {
    if (!ids.length) return;
    setBusy(true); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/landing/republish", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ restore: true, ids }),
      });
      const body = (await res.json()) as { ok?: boolean; updated?: number; skipped?: Array<{ id: string; reason: string }>; message?: string; code?: string };
      if (!res.ok || !body.ok) { setError(body.message ?? body.code ?? "الرجوع ماحصلش."); return; }
      const skipped = body.skipped ?? [];
      setNote(`اترجّعت ${toArabicDigits(String(body.updated ?? 0))} صفحة للنسخة اللي قبل النشر.${skipped.length ? ` ${toArabicDigits(String(skipped.length))} اتخطّت: ${skipped[0]!.reason}` : ""}`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function republish(ids: string[]) {
    if (!ids.length) { setNote("مفيش صفحات محتاجة إعادة نشر."); return; }
    setBusy(true); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/landing/republish", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ ids }),
      });
      const body = (await res.json()) as { ok?: boolean; total?: number; updated?: number; skipped?: Array<{ id: string; reason: string }>; message?: string; code?: string };
      if (!res.ok || !body.ok) { setError(body.message ?? body.code ?? "إعادة النشر ماحصلتش."); return; }
      const skipped = body.skipped ?? [];
      setNote(`اتعاد نشر ${toArabicDigits(String(body.updated ?? 0))} صفحة من ${toArabicDigits(String(body.total ?? 0))}.${skipped.length ? ` ${toArabicDigits(String(skipped.length))} اتخطّت: ${skipped.slice(0, 3).map((item) => item.reason).join(" · ")}` : ""}`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="الصفحات">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="mb-4 border px-3 py-2 text-sm">{note}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted">
          {toArabicDigits(String(rows.length))} صفحة منشورة · {toArabicDigits(String(stale.length))} بفورم قديم
        </span>
        <button
          type="button"
          onClick={() => void republish(stale.map((row) => row.id))}
          disabled={busy || stale.length === 0}
          className="rounded-xl px-3 py-2 text-sm font-bold"
          style={{ background: "var(--ink, #12161c)", color: "#fff", opacity: busy || stale.length === 0 ? 0.5 : 1 }}
        >
          {busy ? "بنعيد النشر…" : "أعد نشر الكل"}
        </button>
      </div>
      {loading && <p className="text-sm text-muted">بنقرا الصفحات…</p>}
      {!loading && rows.length === 0 && <p className="text-sm text-muted">مفيش صفحات منشورة لسه.</p>}
      <div className="grid gap-3">
        {rows.map((row) => {
          const current = (row.body?.html ?? "").includes(CURRENT_FORM);
          return (
            <div key={row.id} className="border px-3 py-3" style={{ borderColor: "var(--line, #e5e8ee)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold">{row.headline ?? row.campaign_promise ?? "بدون عنوان"}</p>
                <span className="text-xs" style={{ color: current ? "var(--accent, #0f766e)" : "var(--destructive, #991b1b)" }}>
                  {current ? "الفورم الجديد" : "فورم قديم — مش بياخد أوردر"}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {toArabicDigits(new Date(row.created_at).toLocaleDateString("ar-EG"))} · <Link href={`/l/${row.id}`} target="_blank" className="underline">افتح الصفحة</Link>
              </p>
              <div className="mt-2 flex gap-4">
                {!current && (
                  <button type="button" onClick={() => void republish([row.id])} disabled={busy} className="text-xs underline">
                    أعد نشر الصفحة دي
                  </button>
                )}
                {row.body?.backup && (
                  <button type="button" onClick={() => void restore([row.id])} disabled={busy} className="text-xs underline">
                    رجّع النسخة اللي قبل النشر
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <Pages />
    </AuthGuard>
  );
}
