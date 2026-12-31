"use client";
// «التوزيع»: رسالة واحدة، وعشرة قنوات، وكل قناة تقول رأيها.
//
// The same words break differently on each channel: TikTok gives 150 characters, Instagram refuses a
// link in the post, Google wants 90. This screen sends one message to the distribution engine and shows
// what each channel accepts as it is, what it drops and why — the copy is the merchant's own, and the
// engine never rewrites it silently.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { shapeFor } from "@/lib/social/shape";
import { toArabicDigits } from "@/lib/text/digits";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, Input, PageHeader, Select, Textarea } from "@/components/ui/kit";
import { humanWriteError } from "@/lib/ui/error-text";

type Channel = { key: string; label: string; maxChars: number; hashtags: number; linkAllowed: boolean };

type Row = { channel: string; journey: string; hook: string; body: string; cta: string; hashtags: string; tag: string; source: string; confidence: string };

type Result = {
  ok?: boolean;
  message?: string;
  publish?: string;
  annotated?: unknown;
  missing?: Array<{ channel: string; label: string; question: string } | string>;
  questions?: string[];
  errors?: string[];
  dropped?: Array<{ index: number; channel: string; reasons: string[] }>;
};

export default function DistributionPage() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [journeys, setJourneys] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [brand, setBrand] = useState("");
  const [link, setLink] = useState("");
  const [journey, setJourney] = useState("");
  const [tag, setTag] = useState("FACT");
  const [source, setSource] = useState("");
  const [confidence, setConfidence] = useState("");
  const [hook, setHook] = useState("");
  const [body, setBody] = useState("");
  const [cta, setCta] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [needs, setNeeds] = useState<string[]>([]);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/social");
      const json = (await res.json()) as { channels?: Channel[]; journeys?: string[] };
      setChannels(json.channels ?? []);
      setJourneys(json.journeys ?? []);
      setJourney((json.journeys ?? [])[0] ?? "");
      setPicked((json.channels ?? []).map((c) => c.key));
    })();
  }, []);

  const limit = useMemo(() => {
    const length = [hook, body, cta, hashtags].filter(Boolean).join("\n\n").length;
    return length;
  }, [hook, body, cta, hashtags]);

  const send = useCallback(async () => {
    setBusy(true);
    setResult(null);
    // Every channel gets the shape it is read in — a subject and a greeting for email, one line for
    // SMS, a script for a call — built from the merchant's own words and fitted to the channel's limit.
    const tags = hashtags.split(/[\s,]+/).filter(Boolean);
    const shaped = picked.map((key) => shapeFor(key, { hook, body, cta, hashtags: tags, link, brand }));
    const posts = shaped.map((row) => ({
      channel: row.channel,
      journey,
      hook: row.hook,
      body: row.body,
      cta: row.cta,
      hashtags: row.hashtags,
      tag,
      source,
      confidence: confidence ? Number(confidence) : undefined,
    }));
    const post = async (rows: typeof posts) => {
      try {
        const res = await fetch("/api/social", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ posts: rows, brandName: brand, link, bannedWords: [] }),
        });
        return (await res.json()) as Result;
      } catch (thrown) {
        // Nine channels come back from one call. A cut network made the screen show nothing at all, with
        // no line saying the copy was never built.
        return { ok: false, message: `التوليد مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}` } as Result;
      }
    };

    setNeeds(shaped.flatMap((row) => row.needs));
    const first = await post(posts);
    // One channel refusing is not the whole set refusing: the channels that pass get their copy, and
    // the ones that do not keep their reason. So a failed set is sent again with only the survivors —
    // the merchant sees nine channels ready and one telling her exactly what to fix.
    if (first.ok === false && (first.dropped ?? []).length && posts.length > (first.dropped ?? []).length) {
      // The engine names a dropped row by its channel's Arabic label («جوجل»), not by the key it was
      // sent with ("google"), so the survivors are picked by position — the index the engine reports.
      const rejected = new Set((first.dropped ?? []).map((row) => row.index));
      const survivors = posts.filter((_, index) => !rejected.has(index));
      const second = await post(survivors);
      setResult({ ...second, dropped: first.dropped, message: first.message });
    } else {
      setResult(first);
    }
    setBusy(false);
  }, [picked, journey, hook, body, cta, hashtags, tag, source, confidence, brand, link]);

  return (
    <AuthGuard>
      <Shell title="التوزيع">
        <PageHeader
          eyebrow="النمو"
          title="التوزيع"
          description="رسالة واحدة بتتوزع على القنوات. القناة اللي مش هتاخد النص زي ما هو بتقول السبب — الطول، الهاشتاج، أو إن اللينك ممنوع فيها. الكلام كلامك، والمحرك مابيعيدش كتابته من نفسه."
          actions={
            <>
              <Badge tone="neutral">{toArabicDigits(String(limit))} حرف</Badge>
              <Badge tone={picked.length ? "success" : "warning"}>{toArabicDigits(String(picked.length))} قناة مختارة</Badge>
              <Button onClick={() => void send()} disabled={busy || !brand.trim() || !picked.length} loading={busy}>
                {busy ? "بيوزّع…" : "وزّع وافحص"}
              </Button>
            </>
          }
        />

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "var(--space-4)", minWidth: 0 }}>
          {result && result.ok === false ? (
            <Banner tone="error" title="التوزيع ماحصلش">{result.message ?? "السبب مش واضح."}</Banner>
          ) : null}

          <Card title="الرسالة" description="مين بيكلم مين، وعلى أنهي مرحلة.">
            <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
              <Input label="اسم البراند" value={brand} onChange={setBrand} placeholder="اسم براند المشروع" />
              <Input label="رابط الطلب" value={link} onChange={setLink} placeholder="https://…" />
              <Select label="مرحلة الرحلة" value={journey} onChange={setJourney} options={journeys.map((item) => ({ value: item, label: item }))} />
            </div>
          </Card>

          <Card title="النص" description="أول سطر هو اللي بيوقف السكرول؛ الباقي بيبني عليه.">
            <div style={{ display: "grid", gap: "var(--space-4)" }}>
              <Input label="أول سطر (الهوك)" value={hook} onChange={setHook} />
              <Textarea label="النص" value={body} onChange={setBody} rows={4} />
              <Input label="الطلب (CTA)" value={cta} onChange={setCta} />
              <Input label="الهاشتاجات" value={hashtags} onChange={setHashtags} placeholder="#ساعات #مصر" />
            </div>
          </Card>

          <Card title="التعليم والمصدر" description="كل رسالة بتقول هي معلومة ولا استنتاج ولا افتراض — والمصدر مطلوب للمعلومة.">
            <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
              <Select
                label="التعليم"
                value={tag}
                onChange={setTag}
                options={[
                  { value: "FACT", label: "معلومة" },
                  { value: "INFERENCE", label: "استنتاج" },
                  { value: "ASSUMPTION", label: "افتراض" },
                ]}
              />
              <Input label="المصدر (لازم لو FACT)" value={source} onChange={setSource} placeholder="صفحة المنتج · البراند برين" />
              <Input label="الثقة % (لازم لو ASSUMPTION)" value={confidence} onChange={(next) => setConfidence(next.replace(/[^0-9]/g, ""))} inputMode="numeric" />
            </div>
          </Card>

          <Card title="القنوات" description="اضغطي على القناة تشيلها أو ترجّعها. كل قناة ليها حد حروف وهاشتاجات وقاعدة لينك.">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {channels.map((channel) => {
                const on = picked.includes(channel.key);
                return (
                  <button
                    key={channel.key}
                    type="button"
                    onClick={() => setPicked((was) => (on ? was.filter((k) => k !== channel.key) : [...was, channel.key]))}
                    title={`${channel.maxChars} حرف · ${channel.hashtags} هاشتاج · ${channel.linkAllowed ? "اللينك مسموح" : "بدون لينك"}`}
                    style={{
                      border: `1px solid ${on ? "var(--accent-solid)" : "var(--border-default)"}`,
                      background: on ? "var(--accent-soft)" : "var(--surface-card)",
                      color: on ? "var(--accent-text)" : "var(--text-secondary)",
                      borderRadius: "var(--radius-pill)",
                      padding: "7px 14px",
                      fontSize: "var(--text-13)",
                      fontWeight: 600,
                      cursor: "pointer",
                      fontFamily: "inherit",
                      transition: "background 140ms ease, border-color 140ms ease",
                    }}
                  >
                    {channel.label}
                  </button>
                );
              })}
            </div>
          </Card>

          {result ? (
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "var(--space-4)", minWidth: 0 }}>
              {result.publish ? (
                <Card title="الكوبي الجاهز للنشر" description="النص النهائي زي ما القنوات هتقراه.">
                  <pre style={{ whiteSpace: "pre-wrap", margin: 0, fontFamily: "inherit", fontSize: "var(--text-13)", lineHeight: 1.9, color: "var(--text-primary)" }}>{result.publish}</pre>
                </Card>
              ) : null}

              {(result.dropped ?? []).length ? (
                <Card title={`مش هتاخدها كده (${toArabicDigits(String(result.dropped!.length))})`} description="كل قناة وسببها — مفيش رفض صامت.">
                  <ul style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 6, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
                    {result.dropped!.map((row, index) => (
                      <li key={`${row.channel}-${index}`}>
                        <strong style={{ color: "var(--text-primary)" }}>{row.channel}:</strong> {row.reasons.join(" · ")}
                      </li>
                    ))}
                  </ul>
                </Card>
              ) : null}

              {needs.length ? <Banner tone="warning" title="ناقص منك">{needs.join(" · ")}</Banner> : null}
              {(result.missing ?? []).length ? <Banner tone="info" title="محتاج إجابة">{(result.missing ?? []).join(" · ")}</Banner> : null}
            </div>
          ) : null}
        </div>
      </Shell>
    </AuthGuard>
  );
}
