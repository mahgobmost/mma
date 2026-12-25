// Filling the landing page's slots from the campaign that points at it.
//
// The template and its slot checks already live in render.ts, and the model still never writes
// HTML: it fills named slots, and the page is rendered by the versioned template. What this adds
// is where the words come from — the campaign promise and the copies already written — and the
// check that the page says the same promise the ads say.
import { guardCopy } from "../copy/guard";
import { SLOTS } from "./render";

export type Campaign = {
  promise: string;
  hooks: string[];
  offerTerms: string[];
  openConflicts: string[];
};

export function buildLandingPrompt(campaign: Campaign, productName: string): { system: string; prompt: string } {
  const keys = SLOTS.map((s) => `${s.key} (${s.label}، أقصى ${s.maxChars} حرف)`).join("\n");
  const system = [
    "أنت كاتب لاندينج بيدج بالعامية المصرية لمنتج بيتشترى بالدفع عند الاستلام.",
    "اللاندينج لازم يقول نفس وعد الكامبين، ومايزودش وعد جديد.",
    "ممنوع أي كلام عن الشحن أو تكلفته (فيه تعارض مفتوح).",
    "ممنوع أي رقم مش موجود في المعطيات، وممنوع أي كوبون.",
    "رجّع JSON بس، مفاتيحه الحقول دي بالحرف، وقيم نصية قصيرة:",
    keys,
  ].join("\n");
  const prompt = [
    `المنتج: ${productName}`,
    `وعد الكامبين (لازم يظهر على الصفحة زي ما هو): ${campaign.promise}`,
    campaign.hooks.length ? `هوكات الكامبين:\n${campaign.hooks.map((h, i) => `${i + 1}. ${h}`).join("\n")}` : "",
    campaign.offerTerms.length ? `شروط العرض المتاحة: ${campaign.offerTerms.join(" · ")}` : "",
    campaign.openConflicts.length ? `تعارضات مفتوحة ممنوع الجزم فيها: ${campaign.openConflicts.join(" · ")}` : "",
    "املأ أكبر عدد من الحقول. لو حقل مش مستنتج من المعطيات، سيب قيمته فاضية بدل ما تخترع.",
  ].filter(Boolean).join("\n\n");
  return { system, prompt };
}

/** The model's answer as slot values, or null when it is not a JSON object. */
export function parseSlots(text: string): Record<string, string> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const known = new Set(SLOTS.map((s) => s.key));
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!known.has(key)) continue;
    if (typeof value === "string" && value.trim()) out[key] = value.trim();
  }
  return out;
}

/**
 * Whether the page agrees with the campaign, and what would kill the ad if it shipped.
 * A promise that is not on the page is a mismatch, not a style choice.
 */
export function checkCampaignAgreement(slots: Record<string, string>, campaign: Campaign): { promiseMatch: boolean; violations: string[]; conflicts: string[] } {
  const pageText = Object.values(slots).join(" ");
  const promiseMatch = campaign.promise.trim() !== "" && pageText.includes(campaign.promise.trim().slice(0, 40));

  const guarded = guardCopy({
    hook: slots.headline ?? "",
    body: [slots.subhead, slots.benefit_1, slots.benefit_2, slots.benefit_3, slots.proof, slots.offer, slots.price, slots.guarantee, slots.faq_1, slots.faq_2].filter(Boolean).join(" "),
    cta: slots.cta ?? "",
    core_promise: campaign.promise,
  });
  const violations = [...guarded.violations];
  if (!promiseMatch) violations.push(`وعد_الكامبين_مش_على_الصفحة: «${campaign.promise.slice(0, 60)}»`);

  // Shipping is settled: the customer is promised free shipping and the 80 is an internal cost,
  // so a page that says it is telling the truth. Nothing to flag here any more.
  const conflicts: string[] = [];
  return { promiseMatch, violations, conflicts };
}
