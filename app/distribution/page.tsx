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
import { Shell } from "@/components/shell";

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

const FIELD = { width: "100%", boxSizing: "border-box", border: "1px solid var(--line, #e5e7eb)", borderRadius: 10, padding: "9px 12px", fontSize: 13.5, fontFamily: "inherit" } as const;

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
      const res = await fetch("/api/social", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ posts: rows, brandName: brand, link, bannedWords: [] }),
      });
      return (await res.json()) as Result;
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
        <div style={{ display: "grid", gap: 14 }}>
          <p className="text-sm" style={{ color: "var(--muted-foreground)", margin: 0 }}>
            رسالة واحدة بتتوزع على القنوات. القناة اللي مش هتاخد النص زي ما هو بتقول السبب — الطول، الهاشتاج، أو إن اللينك ممنوع فيها.
            الكلام هنا كلامك انت، والمحرك مابيعيدش كتابته من نفسه.
          </p>

          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <label className="text-sm">اسم البراند
              <input style={FIELD} value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="XT Stores" />
            </label>
            <label className="text-sm">رابط الطلب
              <input style={FIELD} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" dir="ltr" />
            </label>
            <label className="text-sm">مرحلة الرحلة
              <select style={FIELD} value={journey} onChange={(e) => setJourney(e.target.value)}>
                {journeys.map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            </label>
          </div>

          <div style={{ display: "grid", gap: 10 }}>
            <label className="text-sm">أول سطر (الهوك)
              <input style={FIELD} value={hook} onChange={(e) => setHook(e.target.value)} />
            </label>
            <label className="text-sm">النص
              <textarea style={{ ...FIELD, minHeight: 90 }} value={body} onChange={(e) => setBody(e.target.value)} />
            </label>
            <label className="text-sm">الطلب (CTA)
              <input style={FIELD} value={cta} onChange={(e) => setCta(e.target.value)} />
            </label>
            <label className="text-sm">الهاشتاجات
              <input style={FIELD} value={hashtags} onChange={(e) => setHashtags(e.target.value)} placeholder="#ساعات #مصر" />
            </label>
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
              <label className="text-sm">التعليم
                <select style={FIELD} value={tag} onChange={(e) => setTag(e.target.value)}>
                  <option value="FACT">FACT</option>
                  <option value="INFERENCE">INFERENCE</option>
                  <option value="ASSUMPTION">ASSUMPTION</option>
                </select>
              </label>
              <label className="text-sm">المصدر (لازم لو FACT)
                <input style={FIELD} value={source} onChange={(e) => setSource(e.target.value)} placeholder="صفحة المنتج · البراند برين" />
              </label>
              <label className="text-sm">الثقة % (لازم لو ASSUMPTION)
                <input style={FIELD} value={confidence} onChange={(e) => setConfidence(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" />
              </label>
            </div>
          </div>

          <div>
            <strong className="text-sm">القنوات</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {channels.map((channel) => {
                const on = picked.includes(channel.key);
                return (
                  <button
                    key={channel.key}
                    type="button"
                    onClick={() => setPicked((was) => (on ? was.filter((k) => k !== channel.key) : [...was, channel.key]))}
                    style={{
                      border: `1px solid ${on ? "var(--primary, #111827)" : "var(--line, #e5e7eb)"}`,
                      background: on ? "var(--primary, #111827)" : "transparent",
                      color: on ? "#fff" : "inherit",
                      borderRadius: 999,
                      padding: "6px 12px",
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                    title={`${channel.maxChars} حرف · ${channel.hashtags} هاشتاج · ${channel.linkAllowed ? "اللينك مسموح" : "بدون لينك"}`}
                  >
                    {channel.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs" style={{ color: "var(--muted-foreground)", marginTop: 8 }}>
              {limit} حرف في الرسالة · {picked.length} قناة مختارة
            </p>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button type="button" onClick={() => void send()} disabled={busy || !brand.trim() || !picked.length} style={{ border: "1px solid #111827", background: busy ? "#9ca3af" : "#111827", color: "#fff", borderRadius: 10, padding: "10px 18px", fontSize: 13.5, fontWeight: 700, cursor: busy ? "default" : "pointer" }}>
              {busy ? "بيوزّع…" : "وزّع وافحص"}
            </button>
            {result && result.ok === false ? <span className="text-sm" style={{ color: "var(--destructive, #a11)", fontWeight: 700 }}>{result.message}</span> : null}
          </div>

          {result ? (
            <div style={{ display: "grid", gap: 12 }}>
              {result.publish ? (
                <section style={{ border: "1px solid var(--line, #e5e7eb)", borderRadius: 12, padding: 12 }}>
                  <strong className="text-sm">الكوبي الجاهز للنشر</strong>
                  <pre style={{ whiteSpace: "pre-wrap", margin: "8px 0 0", fontFamily: "inherit", fontSize: 13.5 }}>{result.publish}</pre>
                </section>
              ) : null}

              {(result.dropped ?? []).length ? (
                <section style={{ border: "1px solid var(--line, #e5e7eb)", borderRadius: 12, padding: 12 }}>
                  <strong className="text-sm">مش هتاخدها كده ({result.dropped!.length})</strong>
                  <ul className="text-sm" style={{ margin: "8px 0 0", paddingInlineStart: 18, display: "grid", gap: 6 }}>
                    {result.dropped!.map((row, i) => (
                      <li key={`${row.channel}-${i}`}>
                        <strong>{row.channel}:</strong> {row.reasons.join(" · ")}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {needs.length ? (
                <p className="text-sm" style={{ margin: 0, color: "var(--muted-foreground)" }}>
                  ناقص منك: {needs.join(" · ")}
                </p>
              ) : null}

              {(result.missing ?? []).length ? (
                <p className="text-sm" style={{ margin: 0, color: "var(--muted-foreground)" }}>ناقص: {(result.missing ?? []).join(" · ")}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      </Shell>
    </AuthGuard>
  );
}
