// Fact validation: what a source is worth, and which sources are refused outright.
//
// The contract already says a FACT must carry a source. That was never enough: a source can be
// a content farm, an anonymous post, or the brand's own marketing page quoted back as if it were
// independent evidence. This scores the source itself and refuses the classes the owner named:
// anonymous sources, low-quality blogs and clickbait.
//
// Deterministic on purpose. Asking a model to grade its own evidence is how a 9.9 appears next
// to a claim nobody checked.
import type { AgentOutput, Claim } from "./output-contract";

export type SourceTier = "primary" | "high" | "medium" | "low" | "rejected";

export type SourceVerdict = { source: string; tier: SourceTier; score: number; reasons: string[] };

const PRIMARY = ["gov", "gov.eg", "gov.sa", "gov.ae", "europa.eu", "who.int", "worldbank.org", "imf.org", "oecd.org"];
const HIGH = [
  "reuters.com", "apnews.com", "bloomberg.com", "ft.com", "wsj.com", "economist.com", "statista.com",
  "nielsen.com", "kantar.com", "similarweb.com", "shopify.com", "salla.sa", "zid.sa", "noon.com", "amazon.com",
];
const MEDIUM = ["medium.com", "substack.com", "techcrunch.com", "wamda.com", "enterprise.press", "menabytes.com", "hbr.org", "gartner.com"];
const REJECTED = [
  "answerspedia", "koala.sh", "bit.ly", "tinyurl.com", "t.co", "cutt.ly", "scribd.com", "coursehero.com",
  "brainly", "quora.com", "reddit.com", "facebook.com/groups",
];
const ANONYMOUS = ["مجهول", "anonymous", "unknown source", "مصدر مجهول", "سمعت"];

/** A source older than this cannot carry a live market claim. */
const STALE_YEARS = 3;

function host(source: string): string {
  const text = String(source ?? "").trim().toLowerCase();
  if (!text) return "";
  return text.replace(/^https?:\/\//, "").split(/[/?#]/)[0] ?? "";
}

function yearIn(source: string): number | null {
  const match = String(source ?? "").match(/\b(20\d{2})\b/);
  const year = match ? Number(match[1]) : NaN;
  return Number.isFinite(year) ? year : null;
}

/** Grade one source. `now` is a parameter so the same input always gives the same verdict. */
export function assessSource(source: string, now = new Date()): SourceVerdict {
  const text = String(source ?? "").trim();
  if (!text) return { source: text, tier: "rejected", score: 0, reasons: ["مفيش مصدر مكتوب"] };
  const lowered = text.toLowerCase();
  if (ANONYMOUS.some((word) => lowered.includes(word))) {
    return { source: text, tier: "rejected", score: 0, reasons: ["مصدر مجهول — مرفوض"] };
  }
  if (REJECTED.some((word) => lowered.includes(word))) {
    return { source: text, tier: "rejected", score: 5, reasons: ["منتدى أو مزرعة محتوى أو مختصر لينك"] };
  }
  const domain = host(text);
  const isPrimary = PRIMARY.some((d) => domain === d || domain.endsWith(`.${d}`));
  const isHigh = HIGH.some((d) => domain === d || domain.endsWith(`.${d}`));
  const isMedium = MEDIUM.some((d) => domain === d || domain.endsWith(`.${d}`));
  const internal = /^(brand_brain|brand|offers|company|messaging|audience|market|competitors)\./i.test(text);

  let tier: SourceTier = "low";
  let score = 40;
  const reasons: string[] = [];
  if (isPrimary) { tier = "primary"; score = 90; reasons.push("جهة رسمية أو مصدر أولي"); }
  else if (isHigh) { tier = "high"; score = 80; reasons.push("جهة معروفة ومتخصصة"); }
  else if (isMedium) { tier = "medium"; score = 55; reasons.push("موقع متخصص — قرينة مش دليل وحيد"); }
  else if (internal) { tier = "medium"; score = 50; reasons.push("مصدر داخلي من البراند برين — دليل عن البراند، مش عن السوق"); }
  else if (domain) { tier = "low"; score = 35; reasons.push("موقع مش معروف — محتاج مصدر تاني يسنده"); }
  else { tier = "low"; score = 30; reasons.push("مصدر حر مش لينك ولا حقل معروف"); }

  const year = yearIn(text);
  if (year !== null && now.getFullYear() - year > STALE_YEARS) {
    score = Math.max(0, score - 30);
    reasons.push(`قديم (${year})`);
  }
  return { source: text, tier, score, reasons };
}

/** A claim is only as good as its weakest support. */
export function claimScore(claim: Claim, now = new Date()): number {
  const source = String(claim.source ?? "").trim();
  return source ? assessSource(source, now).score : 0;
}

/** Validator errors, so the stage's one corrective retry is triggered by them. */
export function sourceQualityErrors(output: AgentOutput, now = new Date()): string[] {
  const errors: string[] = [];
  const facts = (output.facts ?? []).filter((c) => c.tag === "FACT");
  facts.forEach((claim, index) => {
    const verdict = assessSource(String(claim.source ?? ""), now);
    // Refused outright: anonymous, a forum, a content farm, a link shortener. A merely obscure
    // site is not a rejection — it is a weaker citation, and the judge is told to weigh it.
    if (verdict.tier === "rejected") errors.push(`source_rejected:facts[${index}]:${verdict.reasons[0] ?? "مصدر مرفوض"}`);
    // Confidence arrives as 0-100 in the contract and as 0-1 from some agents; both mean the same.
    const raw = Number(claim.confidence ?? 0);
    const confidence = Number.isFinite(raw) && raw > 0 && raw <= 1 ? raw * 100 : raw;
    if (Number.isFinite(confidence) && confidence > 0 && confidence < 50) {
      errors.push(`fact_low_confidence:facts[${index}]:${confidence}`);
    }
  });
  return errors;
}

/** How many facts rest on a source worth less than a known outlet. Read by the judge, not a gate. */
export function weakSourceCount(output: AgentOutput, now = new Date()): number {
  return (output.facts ?? []).filter((c) => c.tag === "FACT" && assessSource(String(c.source ?? ""), now).tier === "low").length;
}
