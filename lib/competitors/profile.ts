// What one competitor's page actually says, and what it does not.
//
// The competitor engine starts from a page because that is the only evidence available without
// a search key: the platform, the tracking it loads, the prices it prints, the words it sells
// with. Anything the page cannot show — ad spend, revenue, what works for them — is marked
// "مش متأكد" instead of being guessed, and every value carries the sentence it came from.

import type { SiteFacts } from "../analyze/site";

export type Certainty = "FACT" | "INFERENCE" | "UNSURE";
export type ProfileField = { key: string; value: string; certainty: Certainty; quote: string | null };

export type CompetitorProfile = {
  website: string;
  fields: ProfileField[];
  unsure: string[];
};

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export function profileFromPage(facts: SiteFacts): CompetitorProfile {
  const fields: ProfileField[] = [];
  const unsure: string[] = [];
  const add = (key: string, value: string, certainty: Certainty, quote: string | null) => {
    if (!value.trim()) return;
    fields.push({ key, value: value.trim(), certainty, quote });
  };

  add("website", facts.url, "FACT", facts.title ?? null);
  add("title", String(facts.title ?? ""), "FACT", facts.title ?? null);
  if (facts.tech.platform) add("platform", String(facts.tech.platform), "FACT", null);
  else unsure.push("البلاتفورم اللي بيبيع عليه");

  const tracking = [facts.tech.pixel ? "Meta Pixel" : null, facts.tech.ga ? "Google Analytics" : null, facts.tech.gtm ? "Google Tag Manager" : null].filter(Boolean) as string[];
  if (tracking.length) add("runs_ads", `بيحمّل أدوات تتبّع إعلانات: ${tracking.join(" · ")}`, "INFERENCE", null);
  else {
    add("runs_ads", "مفيش أدوات تتبّع ظاهرة على الصفحة", "INFERENCE", null);
    unsure.push("بيشغّل إعلانات ولا لأ (مفيش تتبّع ظاهر، ومش معناه إنه مش بيشتغل)");
  }

  if (facts.prices.length) {
    const list = facts.prices.slice(0, 5).map((p) => `${p.amount} ${p.currency}`);
    add("pricing", `الأسعار المعلنة: ${list.join(" · ")}`, "FACT", facts.prices[0]!.quote);
  } else unsure.push("تسعيره (الصفحة مفيهاش سعر معلن)");

  if (facts.copyLines.length) add("copy_angles", facts.copyLines.slice(0, 6).join(" · "), "FACT", facts.copyLines[0]!);
  else unsure.push("الكوبي والكريتيف اللي بيشتغل بيهم (الصفحة مفيهاش كوبي كفاية)");

  if (facts.ctas.length) add("ctas", facts.ctas.slice(0, 5).join(" · "), "FACT", facts.ctas[0] ?? null);

  const offers = [...facts.guarantee, ...facts.shipping, ...facts.cashOnDelivery].map((e) => e.quote);
  if (offers.length) add("offer_terms", offers.slice(0, 5).join(" · "), "FACT", offers[0]!);
  else unsure.push("شروط العرض (شحن · ضمان · دفع عند الاستلام)");

  if (facts.trust.length) add("trust", facts.trust.slice(0, 4).map((t) => t.quote).join(" · "), "FACT", facts.trust[0]!.quote);
  else unsure.push("إشارات الثقة");

  // Strengths and weaknesses are a judgement over what was found, so they are INFERENCE and
  // they name the fact they rest on — never a ranking the page did not state.
  const strengths: string[] = [];
  if (facts.guarantee.length) strengths.push("بيعلن ضمان");
  if (facts.cashOnDelivery.length) strengths.push("بيعلن دفع عند الاستلام");
  if (facts.trust.length) strengths.push("بيعلن أرقام ثقة");
  if (facts.faq.length) strengths.push("عنده أسئلة شائعة على الصفحة");
  if (strengths.length) add("strengths", strengths.join(" · "), "INFERENCE", facts.guarantee[0]?.quote ?? null);

  const weaknesses: string[] = [];
  if (!facts.prices.length) weaknesses.push("مفيش سعر معلن");
  if (!facts.guarantee.length) weaknesses.push("مفيش ضمان مكتوب");
  if (!facts.faq.length) weaknesses.push("مفيش أسئلة شائعة");
  if (!facts.ctas.length) weaknesses.push("مفيش CTA واضح");
  if (weaknesses.length) add("weaknesses", weaknesses.join(" · "), "INFERENCE", null);

  unsure.push("اللي ناجح معاه فعلًا", "ميزانيته الإعلانية", "مبيعاته", "المنافسين اللي مش على رادار البحث");

  return { website: host(facts.url), fields, unsure: Array.from(new Set(unsure)) };
}
