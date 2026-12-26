"use client";
// The landing page the campaign points at, with its checks next to it.
//
// Built from the campaign, not from a form: one press reads the promise and the copies and fills
// the template. The promise match, the violations and the open conflicts are shown with the page,
// because a page that quietly disagrees with its ads is the failure this screen exists to catch.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
  // The build can refuse because the brain is missing the price or the name; then the way forward is
  // the brand brain itself, not a retry.
  const [needsBrain, setNeedsBrain] = useState(false);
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
    setBusy(true); setError(null); setNote(null); setNeedsBrain(false);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/landing/generate", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId }) });
      const body = (await res.json()) as { ok?: boolean; code?: string; message?: string; filled?: number; slots_total?: number; promise_match?: boolean; violations?: string[]; conflicts?: string[]; omitted?: string[] };
      if (!res.ok || !body.ok) { setError(body.message ?? "البناء فشل — السبب مش واضح."); setNeedsBrain(body.code === "brain_incomplete"); return; }
      setNote(`اتبنى ${body.filled} من ${body.slots_total} خانة · وعد الكامبين ${body.promise_match ? "موجود على الصفحة" : "مش موجود"} · ${(body.violations ?? []).length} مخالفة · ${(body.conflicts ?? []).length} تعارض`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="اللاندينج">
      {error && (
        <div className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>
          <p style={{ margin: 0 }}>{error}</p>
          {needsBrain && (
            <Link href={`/brand/?id=${projectId}`} className="btn btn-quiet" style={{ marginTop: 8, fontSize: 12 }}>افتح البراند برين</Link>
          )}
        </div>
      )}
      {note && <p className="mb-4 border border-line px-3 py-2 text-xs">{note}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button onClick={build} disabled={busy} className="btn btn-primary">{busy ? "بيبني…" : "ابني اللاندينج من الكامبين"}</button>
        <span className="text-xs text-muted">الوعد من البرين والهوكات من الكوبيز — مفيش خانة مطلوب منك تملأها.</span>
        <Link href={`/studio/?id=${projectId}`} className="btn btn-quiet" style={{ fontSize: 12 }}>ابنِ الصفحة في الإديتور</Link>
      </div>

      {!row && (
        <p className="text-xs text-muted">
          مفيش صفحة متخزنة للمشروع ده لسه. البناء من الكامبين محتاج موديل متظبط؛ <Link href={`/studio/?id=${projectId}`} style={{ fontWeight: 700 }}>الإديتور</Link> بيبني الصفحة من حقائق تكتبها بنفسك، من غير موديل.
        </p>
      )}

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
            {row.body?.html && (
              <iframe
                title="معاينة الصفحة"
                srcDoc={row.body.html}
                className="mt-3 w-full border border-line"
                style={{ height: 620 }}
              />
            )}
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
