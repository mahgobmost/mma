"use client";
// The landing page the campaign points at, with its checks next to it.
//
// Built from the campaign, not from a form: one press reads the promise and the copies and fills
// the template. The promise match, the violations and the open conflicts are shown with the page,
// because a page that quietly disagrees with its ads is the failure this screen exists to catch.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { toArabicDigits } from "@/lib/text/digits";
import { SLOTS } from "@/lib/landing/render";

const SLOT_LABEL = new Map(SLOTS.map((s) => [s.key, s.label]));

type Row = {
  id: string;
  campaign_promise: string;
  headline: string;
  subheadline: string | null;
  body: { slots?: Record<string, string>; html?: string; omitted?: string[]; questions?: string[] };
  promise_match: boolean;
  violations: string[];
  conflicts: string[];
  created_at: string;
};

function Landing() {
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    if (!projectId) { setError("اللينك ناقص — لازم يكون فيه ?id=<المشروع>."); return; }
    const { data, error: readError } = await supabase()
      .from("landing_pages")
      .select("id,campaign_promise,headline,subheadline,body,promise_match,violations,conflicts,created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1);
    if (readError) { setError(readError.message); return; }
    setRow(((data ?? [])[0] ?? null) as Row | null);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  async function build() {
    setBusy(true); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/landing/generate", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId }) });
      const body = (await res.json()) as { ok?: boolean; code?: string; message?: string; filled?: number; slots_total?: number; promise_match?: boolean; violations?: string[]; conflicts?: string[]; omitted?: string[] };
      if (!res.ok || !body.ok) { setError(`${body.code ?? "error"}: ${body.message ?? "البناء فشل."}`); return; }
      setNote(`اتبنى ${body.filled} من ${body.slots_total} خانة · وعد الكامبين ${body.promise_match ? "موجود على الصفحة" : "مش موجود"} · ${(body.violations ?? []).length} مخالفة · ${(body.conflicts ?? []).length} تعارض`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="اللاندينج">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="mb-4 border border-line px-3 py-2 text-xs">{note}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button onClick={build} disabled={busy} className="btn btn-primary">{busy ? "بيبني…" : "ابني اللاندينج من الكامبين"}</button>
        <span className="text-xs text-muted">الوعد من البرين والهوكات من الكوبيز — مفيش خانة مطلوب منك تملأها.</span>
      </div>

      {!row && <p className="text-xs text-muted">مفيش صفحة متخزنة للمشروع ده لسه.</p>}

      {row && (
        <section className="space-y-3">
          <div className="border border-line px-3 py-2 text-xs">
            <span className="text-muted">وعد الكامبين: </span>{toArabicDigits(row.campaign_promise)}
            <span className="mx-2 text-muted">·</span>
            <span className={row.promise_match ? "" : "text-[var(--destructive)]"}>{row.promise_match ? "موجود على الصفحة" : "مش موجود على الصفحة"}</span>
          </div>
          {row.violations.length > 0 && (
            <div className="border px-3 py-2 text-xs" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>
              {row.violations.map((v) => <p key={v}>{toArabicDigits(v)}</p>)}
            </div>
          )}
          {row.conflicts.length > 0 && (
            <div className="border border-line px-3 py-2 text-xs">
              <p className="mb-1 font-semibold">تعارضات مفتوحة — ممنوع الجزم فيها</p>
              {row.conflicts.map((c) => <p key={c} className="text-muted">{toArabicDigits(c)}</p>)}
            </div>
          )}
          <article className="border border-line p-4">
            <h2 className="text-sm font-semibold">{toArabicDigits(row.headline)}</h2>
            {row.subheadline && <p className="mt-1 text-xs text-muted">{toArabicDigits(row.subheadline)}</p>}
            <div className="mt-3 space-y-1 text-xs">
              {Object.entries(row.body?.slots ?? {}).filter(([k]) => !["headline", "subhead"].includes(k)).map(([k, v]) => (
                <p key={k}><span className="text-muted">{SLOT_LABEL.get(k) ?? k}: </span>{toArabicDigits(String(v))}</p>
              ))}
            </div>
            {(row.body?.omitted ?? []).length > 0 && <p className="mt-2 text-xs text-muted">أقسام اتشالت: {(row.body?.omitted ?? []).join(" · ")}</p>}
          </article>
        </section>
      )}
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Landing /></AuthGuard>;
}
