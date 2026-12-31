"use client";
// The campaign, as the owner reads it: twenty copies with the reason each exists, ten hooks in ten
// shapes, the three angles that carry them, and the landing block. Everything comes from what was
// actually written for this product — nothing here is invented for the page.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { ProjectPicker } from "@/components/project-picker";
import { supabase } from "@/lib/supabase";
import { sentence } from "@/lib/ui/messages";
import { toArabicDigits } from "@/lib/text/digits";
import { humanWriteError } from "@/lib/ui/error-text";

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
  landing: { id: string; body: unknown; content?: unknown } | null;
  code?: string;
  message?: string;
};

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ display: "grid", gap: 4, minWidth: 0, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)" }}>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</span>
      <span style={{ fontSize: "var(--text-xl)", fontWeight: "var(--weight-title)" as unknown as number, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{toArabicDigits(String(value))}</span>
    </div>
  );
}

function CampaignView() {
  const [data, setData] = useState<Campaign | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    // No id is not an error: it is the rail opening the screen. The picker below is the way in.
    if (!projectId) return;
    setLoading(true);
    try {
    const { data: session } = await supabase().auth.getSession();
    const token = session.session?.access_token;
    if (!token) {
      setError("لازم تسجل دخول الأول.");
      setLoading(false);
      return;
    }
    const res = await fetch(`/api/campaign?projectId=${projectId}`, { headers: { authorization: `Bearer ${token}` } });
    const json = (await res.json()) as Campaign;
    if (!json.ok) {
      setError(sentence(json.code, json.message));
      setLoading(false);
      return;
    }
    setData(json);
    } catch (thrown) {
      setError(`قراية الحملة مامشيتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setLoading(false);
    }
  }, [projectId]);
  // The read above had no `catch`: a cut network left `loading` true for good, so the screen span forever
  // with no sentence. Now the failure says what happened and the spinner stops.

  useEffect(() => {
    void load();
  }, [load]);

  // The page stores its words in `body`. This read asked for `content`, a column the table never had,
  // so the landing block on the campaign screen was always empty. The words are the page's slots.
  const landingBody = (data?.landing?.content ?? data?.landing?.body) as { slots?: Record<string, unknown> } | undefined;
  const landing = (landingBody?.slots ?? landingBody) as
    | { headline?: string; subheadline?: string; features?: string[]; faq?: Array<{ q?: string; a?: string }>; cta?: string }
    | undefined;

  return (
    <AuthGuard>
      <Shell title={data?.product ? `الحملة — ${data.product}` : "الحملة"}>
        <PageHeader
          eyebrow="البراند"
          title={data?.product ? `الحملة — ${data.product}` : "الحملة"}
          description="الكوبيز اللي اتكتبت للمنتج ده، وأشكال الهوكس، والزوايا اللي شايلاها، ونسخة اللاندنج. كل حاجة من اللي اتكتب فعلًا — مفيش حاجة متخترعة للصفحة."
          actions={
            data ? (
              <>
                <Badge tone="success">{`${toArabicDigits(String(data.stock.clean_copies))} كوبي نظيفة`}</Badge>
                <Badge tone="neutral">{`${toArabicDigits(String(data.stock.distinct_combinations))} تركيبة مختلفة`}</Badge>
                <Badge tone="info">{`${toArabicDigits(String(data.hooks.length))} هوك`}</Badge>
                <Badge tone="info">{`${toArabicDigits(String(data.angles.length))} زاوية`}</Badge>
              </>
            ) : null
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {/* Choosing happens on the screen that needs the project, and a single project is not a choice:
              the picker opens it on its own. Sending her to /report to choose, on a screen that then says
              something else about the same project, was a circle she had to walk twice. */}
          {!projectId ? (
            <ProjectPicker
              basePath="/campaign"
              title="الحملة"
              description="الحملة بتتقرا لمشروع واحد. لو عندك مشروع واحد بنفتحه على طول من غير ما تختاري."
            />
          ) : null}
          {error ? <Banner tone="error" title="الحملة مفتحتش">{error}</Banner> : null}
          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={110} />
              <Skeleton height={110} />
            </div>
          ) : null}

          {data ? (
            <>
              <Card title="المخزون" description="الكوبي النضيف والتركيبات المختلفة، وعدد الهوكس والزوايا.">
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", minWidth: 0 }}>
                  <Metric label="كوبي نظيفة" value={data.stock.clean_copies} />
                  <Metric label="تركيبات مختلفة" value={data.stock.distinct_combinations} />
                  <Metric label="هوكس" value={data.hooks.length} />
                  <Metric label="زوايا" value={data.angles.length} />
                </div>
              </Card>

              <Card title="الكوبيز — كل واحدة بسببها" description={`${toArabicDigits(String(data.copies.length))} كوبي، وكل واحدة مكتوب ليه اتكتبت كده.`}>
                {data.copies.length === 0 ? (
                  <EmptyState art="generic" title="مفيش كوبيز للمشروع ده" description="ولّد كوبيز من شاشة الكوبيز، وهتلاقيها هنا بزواياها وأسبابها." />
                ) : (
                  <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", minWidth: 0 }}>
                    {data.copies.map((copy, i) => (
                      <div key={i} style={{ display: "grid", gap: 6, border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: "var(--space-3)", minWidth: 0 }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", lineHeight: 1.7 }}>{copy.hook}</strong>
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.9 }}>{copy.body}</span>
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{copy.cta}</span>
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8, borderTop: "1px solid var(--border-hair)", paddingTop: 6 }}>{copy.why}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card title="الهوكس — كل شكل لوحده" description={`${toArabicDigits(String(data.hooks.length))} هوك في ${toArabicDigits(String(data.hooks.length))} شكل.`}>
                {data.hooks.length === 0 ? (
                  <EmptyState art="generic" title="مفيش هوكس لسه" description="الهوكس بتتولد مع الكوبيز، فأول ما يتكتب كوبي هتظهر هنا." />
                ) : (
                  <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                    {data.hooks.map((hook, i) => (
                      <div key={i} style={{ display: "grid", gap: 4, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-2)", minWidth: 0 }}>
                        <Badge tone="neutral">{hook.shape}</Badge>
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", lineHeight: 1.8 }}>{hook.hook}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card title="الزوايا الإعلانية" description="كل زاوية بشريحتها والاعتراض اللي بتقفله.">
                {data.angles.length === 0 ? (
                  <EmptyState art="generic" title="مفيش زوايا لسه" description="الزوايا بتتجمّع من الكوبيز المكتوبة، فمحتاجة كوبيز الأول." />
                ) : (
                  <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", minWidth: 0 }}>
                    {data.angles.map((angle, i) => (
                      <div key={i} style={{ display: "grid", gap: 4, border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: "var(--space-3)", minWidth: 0 }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{angle.angle}</strong>
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{`الشريحة: ${angle.segment}`}</span>
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{`بتقفل: ${angle.objection}`}</span>
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{`${toArabicDigits(String(angle.count))} كوبي اتكتبوا منها`}</span>
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>{`«${angle.example}»`}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card title="نسخة اللاندنج" description="اللي الصفحة بتقوله: العنوان، الشرح، الميزات، والأسئلة.">
                {landing ? (
                  <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
                    <strong style={{ fontSize: "var(--text-base)", color: "var(--text-primary)", lineHeight: 1.7 }}>{landing.headline ?? "—"}</strong>
                    {landing.subheadline ? <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.8 }}>{landing.subheadline}</span> : null}
                    <ul style={{ display: "grid", gap: 4, margin: 0, paddingInlineStart: 18, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
                      {(landing.features ?? []).map((f, i) => <li key={i}>{f}</li>)}
                    </ul>
                    {(landing.faq ?? []).length > 0 ? (
                      <div style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)" }}>
                        {(landing.faq ?? []).map((item, i) => (
                          <span key={i} style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>{`${item.q ?? ""} — ${item.a ?? ""}`}</span>
                        ))}
                      </div>
                    ) : null}
                    {landing.cta ? <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{landing.cta}</span> : null}
                  </div>
                ) : (
                  <EmptyState art="generic" title="مفيش لاندنج مخزّن" description="المشروع ده لسه مفيهوش نسخة لاندنج متخزنة." />
                )}
              </Card>
            </>
          ) : null}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <CampaignView />
    </AuthGuard>
  );
}
