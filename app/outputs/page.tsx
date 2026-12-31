"use client";
// The outputs screen: the two things the model writes but does not deliver on its own.
//
// A landing page and a set of channel posts are built here from text the run produced. The
// screen does not invent a value: an empty slot comes back as its question, and a post that
// breaks a channel rule comes back with the reason. What the owner sees is what will ship.
import { useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, Field, Input, PageHeader, Textarea } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";

type LandingResult = {
  ok?: boolean;
  html?: string;
  omitted?: string[];
  questions?: string[];
  errors?: string[];
  message?: string;
  code?: string;
};

type SocialResult = {
  ok?: boolean;
  publish?: string;
  annotated?: string;
  coverage?: Record<string, { label: string; total: number; byJourney: Record<string, number> }>;
  missing?: Array<{ channel: string; label: string; question: string }>;
  questions?: string[];
  errors?: string[];
  kept?: number;
  dropped?: Array<{ index: number; channel?: string; reasons: string[] }>;
  message?: string;
  code?: string;
};

const LANDING_SAMPLE = `{
  "headline": "",
  "subhead": "",
  "benefit_1": "",
  "proof": "",
  "offer": "",
  "price": "",
  "guarantee": "",
  "cta": ""
}`;

const SOCIAL_SAMPLE = `[
  {
    "channel": "انستجرام",
    "journey": "واعي بالمشكلة",
    "hook": "",
    "body": "",
    "cta": "",
    "hashtags": [],
    "tag": "FACT",
    "source": ""
  }
]`;

// A JSON box reads left-to-right whatever the page direction is: the braces and the keys are Latin.
const jsonSkin = {
  fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
  fontSize: "var(--text-xs)",
  lineHeight: 1.7,
  color: "var(--text-primary)",
  background: "var(--surface-sunken)",
  border: "1px solid var(--border-default)",
  borderRadius: "var(--radius-field)",
  padding: "10px 12px",
  width: "100%",
  minWidth: 0,
  minHeight: 180,
  boxSizing: "border-box",
  outline: "none",
  resize: "vertical",
} as const;

function parseJson(text: string): { value: unknown; error: string | null } {
  if (!text.trim()) return { value: undefined, error: null };
  try {
    return { value: JSON.parse(text), error: null };
  } catch {
    return { value: undefined, error: "النص اللي فوق مش JSON صالح." };
  }
}

function Outputs() {
  const [brandName, setBrandName] = useState("");
  const [ctaHref, setCtaHref] = useState("");
  const [productName, setProductName] = useState("");
  const [slotsText, setSlotsText] = useState(LANDING_SAMPLE);
  const [landing, setLanding] = useState<LandingResult | null>(null);
  const [landingBusy, setLandingBusy] = useState(false);

  const [link, setLink] = useState("");
  const [bannedWords, setBannedWords] = useState("");
  const [postsText, setPostsText] = useState(SOCIAL_SAMPLE);
  const [social, setSocial] = useState<SocialResult | null>(null);
  const [socialBusy, setSocialBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  // Chrome refuses to navigate a tab to a data: URL, so the preview is a blob the browser
  // makes from the page we were just given. It is the same HTML, opened as a document.
  function openLanding() {
    if (!landing?.html) return;
    const url = URL.createObjectURL(new Blob([landing.html], { type: "text/html;charset=utf-8" }));
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function buildLanding() {
    setLandingBusy(true);
    setLanding(null);
    const parsed = parseJson(slotsText);
    if (parsed.error) {
      setLanding({ ok: false, message: parsed.error });
      setLandingBusy(false);
      return;
    }
    try {
      const response = await fetch("/api/landing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slots: parsed.value, brandName, ctaHref, productName }),
      });
      setLanding((await response.json()) as LandingResult);
    } catch {
      setLanding({ ok: false, message: "الطلب مامشيش — جرّب تاني." });
    } finally {
      setLandingBusy(false);
    }
  }

  async function buildSocial() {
    setSocialBusy(true);
    setSocial(null);
    setCopied(false);
    const parsed = parseJson(postsText);
    if (parsed.error) {
      setSocial({ ok: false, message: parsed.error });
      setSocialBusy(false);
      return;
    }
    try {
      const response = await fetch("/api/social", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          posts: parsed.value,
          brandName,
          link,
          bannedWords: bannedWords.split(/[،,]/).map((w) => w.trim()).filter(Boolean),
        }),
      });
      setSocial((await response.json()) as SocialResult);
    } catch {
      setSocial({ ok: false, message: "الطلب مامشيش — جرّب تاني." });
    } finally {
      setSocialBusy(false);
    }
  }

  async function copyPublish() {
    if (!social?.publish) return;
    try {
      await navigator.clipboard.writeText(social.publish);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const postCount = Object.values(social?.coverage ?? {}).reduce((n, row) => n + row.total, 0);
  const list = { display: "grid", gap: 4, margin: "8px 0 0", paddingInlineStart: 18, fontSize: "var(--text-xs)", lineHeight: 1.8 } as const;

  return (
    <AuthGuard>
      <Shell title="المخرجات">
        <PageHeader
          eyebrow="المخرجات"
          title="المخرجات الجاهزة"
          description="البوابة دي بتاخد النص اللي المراحل طلعته وترجّعه جاهز للنشر. السلات الفاضية بترجع سؤالها، والبوست اللي مش عدّي شروط قناته بيرجع سببه — مفيش حاجة بتتكتب من دماغها."
          actions={<Badge tone="neutral">صفحة هبوط · بوستات قنوات</Badge>}
        />

        <div style={{ display: "grid", gap: "var(--space-5)", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start", minWidth: 0 }}>
          <Card title="صفحة الهبوط" description="السلات بس — الصفحة نفسها قالب في الريبو، والموديل ما بيكتبش HTML.">
            <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
              <Input label="اسم البراند" value={brandName} onChange={setBrandName} placeholder="XT Stores" />
              <Field label="رابط الطلب في المتجر">
                <input
                  dir="ltr"
                  value={ctaHref}
                  onChange={(event) => setCtaHref(event.target.value)}
                  placeholder="https://xtstores.online/order"
                  style={{ ...jsonSkin, minHeight: 40, fontFamily: "var(--font-body)", fontSize: "var(--text-sm)" }}
                />
              </Field>
              <Input label="اسم المنتج" value={productName} onChange={setProductName} placeholder="T Ultra" help="اختياري." />
              <Field label="السلات" help="كل سلة فاضية بترجع سؤالها بدل ما تتكتب من دماغها.">
                <textarea dir="ltr" value={slotsText} onChange={(event) => setSlotsText(event.target.value)} style={jsonSkin} spellCheck={false} />
              </Field>
              <div>
                <Button onClick={() => void buildLanding()} loading={landingBusy}>ابنِ الصفحة</Button>
              </div>

              {landing ? (
                <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {landing.ok ? (
                    <>
                      <Banner tone="success" title="الصفحة جاهزة">
                        {landing.omitted?.length ? `اتبنيت من غير: ${landing.omitted.join(" · ")}` : "كل السلات اتعبّت."}
                      </Banner>
                      <div>
                        <Button kind="secondary" onClick={openLanding}>افتح الصفحة في تاب جديد</Button>
                      </div>
                    </>
                  ) : (
                    <Banner tone="error" title="الصفحة مبنيتش">{landing.message ?? "الصفحة مبنيتش."}</Banner>
                  )}
                  {landing.questions?.length ? (
                    <div>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>أسئلة محتاجة إجابة:</span>
                      <ul style={list}>{landing.questions.map((question) => <li key={question}>{question}</li>)}</ul>
                    </div>
                  ) : null}
                  {landing.errors?.length ? (
                    <div>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>ملاحظات:</span>
                      <ul style={{ ...list, color: "var(--text-muted)" }}>{landing.errors.map((item) => <li key={item}>{item}</li>)}</ul>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>

          <Card title="بوستات القنوات" description="كل بوست بيطلع نسختين: نسخة تتنشر، ونسخة معلّمة بالقناة والرحلة والمصدر.">
            <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
              <Field label="رابط الطلب" help="اختياري.">
                <input
                  dir="ltr"
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                  placeholder="https://xtstores.online/order"
                  style={{ ...jsonSkin, minHeight: 40, fontFamily: "var(--font-body)", fontSize: "var(--text-sm)" }}
                />
              </Field>
              <Input label="كلمات ممنوعة" value={bannedWords} onChange={setBannedWords} placeholder="أرخص، مضمون 100٪" help="افصل بينهم بفاصلة." />
              <Field label="البوستات" help="كل بوست لازم يكون فيه قناة ورسالة ووسم مصدر.">
                <textarea dir="ltr" value={postsText} onChange={(event) => setPostsText(event.target.value)} style={jsonSkin} spellCheck={false} />
              </Field>
              <div>
                <Button onClick={() => void buildSocial()} loading={socialBusy}>اتحقّق وطلع البوستات</Button>
              </div>

              {social ? (
                <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {social.ok ? (
                    <>
                      <Banner tone="success" title="عدّت">
                        {`${toArabicDigits(String(postCount))} بوست جاهز للنشر.`}
                      </Banner>
                      <div>
                        <Button kind="secondary" onClick={() => void copyPublish()}>{copied ? "اتنسخت" : "انسخ النسخة اللي تتنشر"}</Button>
                      </div>
                      <pre style={{ ...jsonSkin, minHeight: 0, maxHeight: 260, overflow: "auto", whiteSpace: "pre-wrap" }}>{social.publish}</pre>
                      <details>
                        <summary style={{ cursor: "pointer", fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--text-secondary)" }}>النسخة المعلّمة</summary>
                        <pre style={{ ...jsonSkin, minHeight: 0, maxHeight: 260, overflow: "auto", whiteSpace: "pre-wrap", marginTop: 8 }}>{social.annotated}</pre>
                      </details>
                    </>
                  ) : (
                    <Banner tone="error" title="البوستات معدّتش">
                      {social.message ?? "البوستات معدّتش."}
                      {typeof social.kept === "number" ? ` — ${toArabicDigits(String(social.kept))} بوست عدّى وفضل في الطابور.` : ""}
                    </Banner>
                  )}
                  {social.dropped?.length ? (
                    <div>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>بوستات اتشالت وليه:</span>
                      <ul style={list}>
                        {social.dropped.map((drop) => (
                          <li key={drop.index}>
                            {`بوست ${toArabicDigits(String((drop.index ?? 0) + 1))}${drop.channel ? ` (${drop.channel})` : ""}: ${drop.reasons.join(" · ")}`}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {social.questions?.length ? (
                    <div>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>أسئلة محتاجة إجابة:</span>
                      <ul style={list}>{social.questions.map((question) => <li key={question}>{question}</li>)}</ul>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function OutputsPage() {
  return (
    <AuthGuard>
      <Outputs />
    </AuthGuard>
  );
}
