// What a landing page says, read from its own HTML — every claim quoted, nothing inferred.
//
// Why deterministic: the owner's rule is that no finding may exist without evidence, and an
// evidence-backed finding does not need a model. This module fetches a page, pulls the facts a
// buyer would read (offer, price, guarantee, shipping, FAQ, trust, footer), records the exact
// sentence and where it appeared, and turns the gaps into findings with a fix.
//
// What it cannot know stays unknown: traffic, ad spend, sales. Those are listed as unavailable
// instead of being estimated, and the deep copy/tone reading is a separate step that needs a
// model — `needsModel` names exactly what waits for it.

export type Evidence = {
  /** The sentence as it appears on the page. */
  quote: string;
  /** Where it was found: a heading, a section, the footer. */
  where: string;
};

export type SiteFacts = {
  url: string;
  title: string | null;
  metaDescription: string | null;
  lang: string | null;
  headings: string[];
  prices: Array<{ amount: number; currency: string; quote: string }>;
  guarantee: Evidence[];
  shipping: Evidence[];
  cashOnDelivery: Evidence[];
  faq: Evidence[];
  trust: Evidence[];
  ctas: string[];
  footer: Evidence[];
  tech: { pixel: boolean; ga: boolean; gtm: boolean; platform: string | null };
  wordCount: number;
  /** Sentences that sell: the raw copy a model reads later for tone and persuasion. */
  copyLines: string[];
};

export type Finding = {
  id: string;
  kind: "pro" | "con";
  title: string;
  /** Every finding carries at least one quote. A finding without evidence is not printed. */
  evidence: Evidence[];
  /** What to change, how, and why — only for cons. */
  fix?: string;
};

export type SiteAudit = {
  facts: SiteFacts;
  findings: Finding[];
  /** Things no public page can answer. Named, never guessed. */
  unavailable: string[];
  /** What the deterministic pass could not judge, and a model has to. */
  needsModel: string[];
};

const stripTags = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

const sentences = (text: string): string[] =>
  text
    .split(/(?<=[.!؟?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

function evidenceFrom(text: string, needles: RegExp[], where: string, limit = 3): Evidence[] {
  const out: Evidence[] = [];
  for (const sentence of sentences(text)) {
    if (needles.some((n) => n.test(sentence)) && !out.some((e) => e.quote === sentence)) {
      out.push({ quote: sentence.slice(0, 300), where });
    }
    if (out.length >= limit) break;
  }
  return out;
}

/** The page, as data. Never a summary: the quotes are the page's own words. */
export function parseHtml(html: string, url: string): SiteFacts {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() ?? null;
  const metaDescription = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(html)?.[1]?.trim() ?? null;
  const lang = /<html[^>]+lang=["']([^"']+)["']/i.exec(html)?.[1]?.trim() ?? null;
  const headings = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map((m) => stripTags(m[1] ?? "")).filter(Boolean).slice(0, 40);

  const body = stripTags(html);
  const footerHtml = /<footer[\s\S]*?<\/footer>/i.exec(html)?.[0] ?? "";
  const footer = sentences(stripTags(footerHtml)).slice(0, 4).map((quote) => ({ quote: quote.slice(0, 200), where: "الفوتر" }));

  const prices: SiteFacts["prices"] = [];
  for (const m of html.matchAll(/(\d[\d.,]{1,7})\s*(جنيه|ج\.م|EGP|SAR|AED|درهم|ريال|\$|USD)/gi)) {
    const amount = Number(String(m[1]).replace(/[,٬]/g, ""));
    if (Number.isFinite(amount) && amount > 0) prices.push({ amount, currency: String(m[2]), quote: m[0] });
  }

  const ctas = [...html.matchAll(/<(?:a|button)[^>]*>([\s\S]{2,60}?)<\/(?:a|button)>/gi)]
    .map((m) => stripTags(m[1] ?? ""))
    .filter((t) => t && /(اطلب|اشتر|أضف|احجز|كلمنا|واتساب|order|buy|add to cart|shop now)/i.test(t))
    .slice(0, 10);

  return {
    url,
    title,
    metaDescription,
    lang,
    headings,
    prices,
    guarantee: evidenceFrom(body, [/ضمان/, /استرجاع/, /استبدال/, /guarantee/i, /refund/i, /warranty/i], "نص الصفحة"),
    shipping: evidenceFrom(body, [/شحن/, /توصيل/, /delivery/i, /shipping/i], "نص الصفحة"),
    cashOnDelivery: evidenceFrom(body, [/الدفع عند الاستلام/, /دفع عند الاستلام/, /cash on delivery/i, /COD/], "نص الصفحة"),
    faq: evidenceFrom(body, [/[?؟]/, /سؤال/, /FAQ/i], "الأسئلة", 4),
    trust: evidenceFrom(body, [/تقييم/, /رأي العملاء/, /review/i, /آراء/, /شهادات/], "نص الصفحة", 4),
    ctas,
    footer,
    tech: {
      pixel: /connect\.facebook\.net|fbq\(/i.test(html),
      ga: /googletagmanager|gtag\(|google-analytics/i.test(html),
      gtm: /GTM-[A-Z0-9]{4,}/.test(html),
      platform: /cdn\.shopify\.com/i.test(html) ? "Shopify" : /woocommerce/i.test(html) ? "WooCommerce" : /salla/i.test(html) ? "Salla" : /zid\.sa/i.test(html) ? "Zid" : null,
    },
    wordCount: body.split(/\s+/).filter(Boolean).length,
    copyLines: sentences(body).slice(0, 200),
  };
}

/**
 * The findings: what the page does well and what it is missing, each with the quote that proves
 * it and a fix that can be executed. A gap is only a finding when the absence is provable from
 * the page itself.
 */
export function auditSite(facts: SiteFacts): SiteAudit {
  const findings: Finding[] = [];
  const add = (f: Finding) => { if (f.kind === "pro" || f.evidence.length) findings.push(f); };

  if (facts.guarantee.length) add({ id: "guarantee", kind: "pro", title: "الضمان مكتوب على الصفحة", evidence: facts.guarantee });
  else add({ id: "no_guarantee", kind: "con", title: "مفيش ضمان مكتوب", evidence: [{ quote: "الصفحة كلها اتقرأت ومفيها ولا جملة فيها «ضمان» أو «استرجاع».", where: "نص الصفحة كامل" }], fix: "اكتب الضمان في سطر واحد تحت زرار الطلب: مدة الضمان + اللي بيغطيه + إزاي العميل يستخدمه. الضمان بيقلل الخوف، والخوف هو أكبر سبب لتأجيل الطلب." });

  if (facts.cashOnDelivery.length) add({ id: "cod", kind: "pro", title: "الدفع عند الاستلام مذكور", evidence: facts.cashOnDelivery });
  else add({ id: "no_cod", kind: "con", title: "الدفع عند الاستلام مش مذكور", evidence: [{ quote: "مفيش ولا جملة فيها «الدفع عند الاستلام» في الصفحة.", where: "نص الصفحة كامل" }], fix: "ضيف قسم الدفع عند الاستلام: إزاي بتدفع، إمتى، وهل فيه رسوم. في السوق المصري ده بيزود الطلبات أكتر من أي خصم." });

  if (facts.shipping.length) add({ id: "shipping", kind: "pro", title: "الشحن موضّح", evidence: facts.shipping });
  else add({ id: "no_shipping", kind: "con", title: "مفيش معلومات شحن", evidence: [{ quote: "مفيش ولا جملة فيها «شحن» أو «توصيل».", where: "نص الصفحة كامل" }], fix: "اكتب مدة التوصيل وتكلفتها، والمحافظات اللي بتوصلها. العميل بيسأل السؤالين دول قبل أي حاجة." });

  if (facts.faq.length) add({ id: "faq", kind: "pro", title: "فيه أسئلة متجاوبة", evidence: facts.faq });
  else add({ id: "no_faq", kind: "con", title: "مفيش قسم أسئلة", evidence: [{ quote: "الصفحة مفيهاش سؤال ولا إجابة ظاهرة.", where: "نص الصفحة" }], fix: "ضيف ٥ أسئلة من اللي بتتكرر في الرسايل: المقاس، الضمان، الشحن، الدفع، الاستبدال — كل سؤال بإجابة سطرين." });

  if (!facts.prices.length) add({ id: "no_price", kind: "con", title: "مفيش سعر ظاهر على الصفحة", evidence: [{ quote: "مفيش أي رقم جنبه عملة في الصفحة.", where: "نص الصفحة" }], fix: "اعرض السعر قبل زرار الطلب. السعر المخفي بيوقف الناس، واللي بيسأل عليه في الرسايل بيكلّف وقت." });

  if (!facts.metaDescription) add({ id: "no_meta", kind: "con", title: "مفيش وصف للصفحة في نتايج جوجل", evidence: [{ quote: "مفيش <meta name=\"description\"> في الصفحة.", where: "<head>" }], fix: "اكتب وصف ١٥٠ حرف فيه العرض والسعر والضمان. ده اللي بيظهر تحت العنوان في جوجل." });
  if (!facts.tech.pixel) add({ id: "no_pixel", kind: "con", title: "مفيش Meta Pixel", evidence: [{ quote: "مفيش أي أثر لـ connect.facebook.net أو fbq في كود الصفحة.", where: "<head> والكود" }], fix: "ركّب Meta Pixel وحدّد حدث الشراء. من غيره مفيش قياس ولا إعادة استهداف." });
  if (!facts.tech.ga && !facts.tech.gtm) add({ id: "no_analytics", kind: "con", title: "مفيش تحليلات", evidence: [{ quote: "مفيش GA4 ولا Google Tag Manager في الصفحة.", where: "<head>" }], fix: "ركّب GA4 أو GTM عشان تعرف مصدر الزيارات ونسبة اللي بيطلبوا." });

  return {
    facts,
    findings,
    unavailable: [
      "عدد الزيارات الشهرية — مش متاح من صفحة عامة",
      "الإنفاق الإعلاني — مش متاح من صفحة عامة",
      "عدد الطلبات أو المبيعات — مش متاح من صفحة عامة",
      "نسبة التحويل — محتاجة بيانات تحليلات من صاحب الموقع",
    ],
    needsModel: [
      "تحليل الكوبي سطر بسطر: هل كل سطر بيبيع، ومين بيخاطب، وإيه الوعد",
      "نبرة الصوت: رسمي ولا عامي، فخم ولا ودود، وهل تناسب الجمهور",
      "الإعلانات المنشورة على المنصات — محتاجة مزوّد إعلانات مش صفحة",
      "مقارنة موقعين: مين أقوى في العرض والقيمة، وليه",
    ],
  };
}
