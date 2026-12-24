"use client";
// The outputs screen: the two things the model writes but does not deliver on its own.
//
// A landing page and a set of channel posts are built here from text the run produced. The
// screen does not invent a value: an empty slot comes back as its question, and a post that
// breaks a channel rule comes back with the reason. What the owner sees is what will ship.
import { useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";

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

  return (
    <Shell title="المخرجات">
      <div className="container-page py-8">
        <h1 className="text-lg font-semibold">المخرجات الجاهزة</h1>
        <p className="mt-1 text-sm text-muted">
          البوابة دي بتاخد النص اللي المراحل طلعته وترجّعه جاهز للنشر. السلات الفاضية بترجع سؤالها، والبوست اللي مش عدّي شروط قناته بيرجع سببه — مفيش حاجة بتتكتب من دماغها.
        </p>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="card p-5">
            <h2 className="font-semibold">صفحة الهبوط</h2>
            <p className="mt-1 text-xs text-muted">السلات بس — الصفحة نفسها قالب في الريبو، والموديل ما بيكتبش HTML.</p>

            <label className="field-label mt-4 block" htmlFor="brand">اسم البراند</label>
            <input id="brand" className="field-input mt-1 w-full" value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="XT Stores" />

            <label className="field-label mt-3 block" htmlFor="cta">رابط الطلب في المتجر</label>
            <input id="cta" className="field-input mt-1 w-full" value={ctaHref} onChange={(e) => setCtaHref(e.target.value)} placeholder="https://xtstores.online/order" />

            <label className="field-label mt-3 block" htmlFor="product">اسم المنتج (اختياري)</label>
            <input id="product" className="field-input mt-1 w-full" value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="T Ultra" />

            <label className="field-label mt-3 block" htmlFor="slots">السلات (JSON)</label>
            <textarea id="slots" dir="ltr" className="field-input mt-1 min-h-48 w-full font-mono text-xs" value={slotsText} onChange={(e) => setSlotsText(e.target.value)} />

            <button onClick={buildLanding} disabled={landingBusy} className="btn btn-primary mt-3">
              {landingBusy ? "بيبني…" : "ابنِ الصفحة"}
            </button>

            {landing && (
              <div className="mt-4 text-sm">
                {landing.ok ? (
                  <>
                    <p className="font-semibold">الصفحة جاهزة{landing.omitted?.length ? ` — من غير: ${landing.omitted.join(" · ")}` : ""}</p>
                    <button onClick={openLanding} className="btn btn-quiet mt-2 text-xs">افتح الصفحة في تاب جديد</button>
                  </>
                ) : (
                  <p className="font-semibold">{landing.message ?? "الصفحة مبنيتش"}</p>
                )}
                {!!landing.questions?.length && (
                  <ul className="mt-2 list-disc pe-5 text-xs">
                    {landing.questions.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                )}
                {!!landing.errors?.length && (
                  <ul className="mt-2 list-disc pe-5 text-xs text-muted">
                    {landing.errors.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">بوستات القنوات</h2>
            <p className="mt-1 text-xs text-muted">كل بوست بيطلع نسختين: نسخة تتنشر، ونسخة معلّمة بالقناة والرحلة والمصدر.</p>

            <label className="field-label mt-4 block" htmlFor="social-link">رابط الطلب (اختياري)</label>
            <input id="social-link" className="field-input mt-1 w-full" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://xtstores.online/order" />

            <label className="field-label mt-3 block" htmlFor="banned">كلمات ممنوعة (بينهم فاصلة)</label>
            <input id="banned" className="field-input mt-1 w-full" value={bannedWords} onChange={(e) => setBannedWords(e.target.value)} placeholder="أرخص، مضمون ١٠٠٪" />

            <label className="field-label mt-3 block" htmlFor="posts">البوستات (JSON)</label>
            <textarea id="posts" dir="ltr" className="field-input mt-1 min-h-48 w-full font-mono text-xs" value={postsText} onChange={(e) => setPostsText(e.target.value)} />

            <button onClick={buildSocial} disabled={socialBusy} className="btn btn-primary mt-3">
              {socialBusy ? "بيتحقق…" : "اتحقّق وطلع البوستات"}
            </button>

            {social && (
              <div className="mt-4 text-sm">
                {social.ok ? (
                  <>
                    <p className="font-semibold">عدّت — {Object.values(social.coverage ?? {}).reduce((n, row) => n + row.total, 0)} بوست</p>
                    <button onClick={copyPublish} className="btn btn-quiet mt-2 text-xs">{copied ? "اتنسخت" : "انسخ النسخة اللي تتنشر"}</button>
                    <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap border border-line p-3 text-xs">{social.publish}</pre>
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-semibold">النسخة المعلّمة</summary>
                      <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap border border-line p-3 text-xs">{social.annotated}</pre>
                    </details>
                  </>
                ) : (
                  <p className="font-semibold">
                    {social.message ?? "البوستات معدّتش"}
                    {typeof social.kept === "number" ? ` — ${social.kept} بوست عدّى وفضل في الطابور` : ""}
                  </p>
                )}
                {!!social.dropped?.length && (
                  <ul className="mt-2 list-disc pe-5 text-xs">
                    {social.dropped.map((d) => (
                      <li key={d.index}>
                        بوست {(d.index ?? 0) + 1}{d.channel ? ` (${d.channel})` : ""}: {d.reasons.join(" · ")}
                      </li>
                    ))}
                  </ul>
                )}
                {!!social.questions?.length && (
                  <ul className="mt-2 list-disc pe-5 text-xs">
                    {social.questions.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </Shell>
  );
}

export default function OutputsPage() {
  return (
    <AuthGuard>
      <Outputs />
    </AuthGuard>
  );
}
