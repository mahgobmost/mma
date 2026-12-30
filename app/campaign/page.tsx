"use client";
// The campaign, as the owner reads it: twenty copies with the reason each exists, ten hooks in ten
// shapes, the three angles that carry them, and the landing block. Everything comes from what was
// actually written for this product — nothing here is invented for the page.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { ProjectPicker } from "@/components/project-picker";
import { supabase } from "@/lib/supabase";
import { sentence } from "@/lib/ui/messages";

type Copy = {
  hook: string;
  body: string;
  cta: string;
  why: string;
  shape: string | null;
  angle: string | null;
  objection: string | null;
  segment: string | null;
  awareness: string | null;
  framework: string | null;
};

type Campaign = {
  ok: boolean;
  product: string;
  stock: { clean_copies: number; distinct_combinations: number };
  copies: Copy[];
  hooks: Array<{ shape: string; hook: string; why: string }>;
  angles: Array<{ angle: string; segment: string; objection: string; count: number; example: string }>;
  landing: { id: string; content: unknown } | null;
  code?: string;
  message?: string;
};

function CampaignView() {
  const [data, setData] = useState<Campaign | null>(null);
  const [error, setError] = useState<string | null>(null);
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    // No id is not an error: it is the rail opening the screen. The picker below is the way in.
    if (!projectId) return;
    const { data: session } = await supabase().auth.getSession();
    const token = session.session?.access_token;
    if (!token) {
      setError("لازم تسجل دخول الأول.");
      return;
    }
    const res = await fetch(`/api/campaign?projectId=${projectId}`, { headers: { authorization: `Bearer ${token}` } });
    const json = (await res.json()) as Campaign;
    if (!json.ok) {
      setError(sentence(json.code, json.message));
      return;
    }
    setData(json);
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const landing = data?.landing?.content as
    | { headline?: string; subheadline?: string; features?: string[]; faq?: Array<{ q?: string; a?: string }>; cta?: string }
    | undefined;

  return (
    <Shell title={data?.product ? `الحملة — ${data.product}` : "الحملة"}>
      {!projectId && <ProjectPicker basePath="/campaign" title="الحملة" description="الحملة بتتقرا لمشروع واحد. اختاري المشروع." />}
      {error && <p className="rounded-xl border border-line px-3 py-2 text-sm" style={{ background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {!data && !error && <p className="text-sm text-muted">بقرا الحملة…</p>}

      {data && (
        <div className="space-y-8">
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="كوبي نظيفة" value={data.stock.clean_copies} />
            <Stat label="تركيبات مختلفة" value={data.stock.distinct_combinations} />
            <Stat label="هوكس" value={data.hooks.length} />
            <Stat label="زوايا" value={data.angles.length} />
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold">٢٠ كوبي — كل واحدة بسببها</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {data.copies.map((copy, i) => (
                <article key={i} className="rounded-2xl border border-line bg-white p-4">
                  <p className="text-sm font-semibold">{copy.hook}</p>
                  <p className="mt-2 text-sm leading-6 ">{copy.body}</p>
                  <p className="mt-2 text-sm">{copy.cta}</p>
                  <p className="mt-3 border-t border-line pt-2 text-xs leading-5 text-muted">{copy.why}</p>
                </article>
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold">١٠ هوكات — ١٠ أشكال</h2>
            <ul className="space-y-2">
              {data.hooks.map((hook, i) => (
                <li key={i} className="rounded-xl border border border-line bg-white p-3">
                  <span className="text-xs text-muted">{hook.shape}</span>
                  <p className="text-sm ">{hook.hook}</p>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold">٣ زوايا إعلانية</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {data.angles.map((angle, i) => (
                <article key={i} className="rounded-2xl border border-line bg-white p-4">
                  <p className="text-sm font-semibold">{angle.angle}</p>
                  <p className="mt-1 text-xs text-muted">الشريحة: {angle.segment}</p>
                  <p className="text-xs text-muted">بتقفل: {angle.objection}</p>
                  <p className="mt-2 text-xs text-muted">{angle.count} كوبي اتكتبوا منها</p>
                  <p className="mt-2 text-sm">«{angle.example}»</p>
                </article>
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold">نسخة اللاندنج</h2>
            {landing ? (
              <article className="rounded-2xl border border-line bg-white p-4">
                <p className="text-lg font-semibold ">{landing.headline ?? "—"}</p>
                {landing.subheadline && <p className="mt-1 text-sm text-muted">{landing.subheadline}</p>}
                <ul className="mt-3 space-y-1 text-sm ">
                  {(landing.features ?? []).map((f, i) => (
                    <li key={i}>• {f}</li>
                  ))}
                </ul>
                <div className="mt-3 space-y-2">
                  {(landing.faq ?? []).map((item, i) => (
                    <p key={i} className="text-xs text-muted">
                      <span className="">{item.q}</span> — {item.a}
                    </p>
                  ))}
                </div>
                {landing.cta && <p className="mt-3 text-sm">{landing.cta}</p>}
              </article>
            ) : (
              <p className="text-sm text-muted">مفيش لاندنج مخزّن للمشروع ده لسه.</p>
            )}
          </section>
        </div>
      )}
    </Shell>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border border-line bg-white p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="text-xl font-semibold ">{value}</p>
    </div>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <CampaignView />
    </AuthGuard>
  );
}
