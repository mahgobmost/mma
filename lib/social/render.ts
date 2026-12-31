// Social posts are copy, not HTML: the model writes text, this file checks it against the
// channel it is going on and hands back two views of the same thing.
//
//   publish    — the copy alone, ready to paste into the channel.
//   annotated  — the same copy with its channel, journey stage and source tag, which is what
//                the owner reads and what the report shows.
//
// The checks are the owner's own rules made mechanical: no number without a source, no
// invented claim, no banned word, no engagement-rate talk, and nothing that will not fit
// where it is going. A post that fails is dropped with the reason, never quietly shortened.
import { CHANNELS, channelOf, journeyOf, type Channel } from "../distribution";

export type PostInput = {
  channel?: unknown;
  journey?: unknown;
  hook?: unknown;
  body?: unknown;
  cta?: unknown;
  hashtags?: unknown;
  /** FACT needs a source, ASSUMPTION needs a confidence, INFERENCE needs neither. */
  tag?: unknown;
  source?: unknown;
  confidence?: unknown;
};

export type Tag = "FACT" | "INFERENCE" | "ASSUMPTION";

export type CleanPost = {
  channel: Channel;
  journey: string;
  hook: string;
  body: string;
  cta: string;
  hashtags: string[];
  /** The copy exactly as it should be pasted. */
  text: string;
  tag: Tag;
  source?: string;
  confidence?: number;
};

export type DroppedPost = { index: number; channel?: string; reasons: string[] };

export type PostCheck = {
  ok: boolean;
  posts: CleanPost[];
  dropped: DroppedPost[];
  errors: string[];
};

const TAGS: Tag[] = ["FACT", "INFERENCE", "ASSUMPTION"];
/** A number the owner did not give is an invented number, whatever it looks like. */
const DIGITS = /[0-90-9]/;
/** The owner's rule: the engagement rate never appears in any output. */
const ENGAGEMENT = /(معد[ّ]?ل التفاعل|نسبة التفاعل|engagement rate)/i;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const list = (value: unknown) => (Array.isArray(value) ? value.map((h) => String(h ?? "").trim()).filter(Boolean) : []);

function joinText(hook: string, body: string, cta: string, hashtags: string[]): string {
  return [hook, body, cta, hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Checks every post against the channel it is going on. A post fails on its own reasons and
 * is dropped; the rest still go out, so one bad line never costs the whole set.
 */
export function checkPosts(input: unknown, options: { bannedWords?: string[] } = {}): PostCheck {
  const rows = Array.isArray(input) ? input : [];
  const banned = list(options.bannedWords).map((w) => w.toLowerCase());
  const posts: CleanPost[] = [];
  const dropped: DroppedPost[] = [];
  const errors: string[] = [];

  if (!rows.length) {
    return { ok: false, posts, dropped, errors: ["posts_empty: مفيش ولا بوست في المخرج."] };
  }

  rows.forEach((row, index) => {
    const reasons: string[] = [];
    const raw = (row && typeof row === "object" ? row : {}) as PostInput;

    const channel = channelOf(String(raw.channel ?? ""));
    const journey = journeyOf(String(raw.journey ?? ""));
    const hook = text(raw.hook);
    const body = text(raw.body);
    const cta = text(raw.cta);
    const hashtags = list(raw.hashtags);
    const tag = (TAGS as string[]).includes(String(raw.tag ?? "").toUpperCase()) ? (String(raw.tag).toUpperCase() as Tag) : undefined;
    const source = text(raw.source);
    const confidenceRaw = raw.confidence;
    const confidence = typeof confidenceRaw === "number" ? confidenceRaw : Number(confidenceRaw);

    // Google's 90 characters and an SMS's 160 have no separate hook or call to action: the single line
    // is all of it. Every other channel keeps both, because a post without them is a post nobody acts on.
    const oneLine = channel?.key === "google" || channel?.key === "sms";
    if (!channel) reasons.push(`unknown_channel: «${String(raw.channel ?? "")}» مش قناة من القايمة.`);
    if (!journey) reasons.push(`unknown_journey: «${String(raw.journey ?? "")}» مش مرحلة من مراحل الرحلة.`);
    if (!hook && !oneLine) reasons.push("empty_hook: مفيش هوك — أول سطر هو اللي بيوقف السكرول.");
    if (!cta && !oneLine) reasons.push("empty_cta: مفيش طلب واضح في آخر البوست.");
    if (!tag) reasons.push("untagged: البوست لازم يتعلّم FACT أو INFERENCE أو ASSUMPTION.");
    if (tag === "FACT" && !source) reasons.push("fact_without_source: FACT من غير مصدر = تخمين مكتوب بثقة.");
    if (tag === "ASSUMPTION" && !(Number.isFinite(confidence) && confidence >= 0 && confidence <= 100)) {
      reasons.push("assumption_without_confidence: ASSUMPTION لازم معاه ثقة من 0 لـ100.");
    }

    const copy = joinText(hook, body, cta, hashtags);

    if (/[<>]/.test(copy)) reasons.push("markup: فيه < أو > — نص بس.");
    if (channel && copy.length > channel.maxChars) {
      reasons.push(`too_long: ${copy.length} حرف و«${channel.label}» بياخد ${channel.maxChars}.`);
    }
    if (channel && hashtags.length > channel.hashtags) {
      reasons.push(`too_many_hashtags: ${hashtags.length} هاشتاج و«${channel.label}» بياخد ${channel.hashtags}.`);
    }
    if (channel && !channel.linkAllowed && /https?:\/\//i.test(copy)) {
      reasons.push(`link_not_allowed: «${channel.label}» مش بياخد لينك في البوست.`);
    }
    // A number in the copy has to come from the owner. FACT + source is how it does.
    if (DIGITS.test(copy) && !(tag === "FACT" && source)) {
      reasons.push("number_without_source: فيه رقم في البوست ومش FACT بمصدر — الأرقام ممنوعة من غير مصدر.");
    }
    if (ENGAGEMENT.test(copy)) {
      reasons.push("engagement_metric: معدل التفاعل ممنوع يظهر في أي مخرج.");
    }
    for (const word of banned) {
      if (word && copy.toLowerCase().includes(word)) reasons.push(`banned_word: «${word}» من الكلمات الممنوعة عند العميل.`);
    }

    if (reasons.length || !channel || !journey || !tag) {
      dropped.push({ index, channel: channel?.label ?? String(raw.channel ?? ""), reasons });
      errors.push(...reasons);
      return;
    }

    posts.push({
      channel,
      journey,
      hook,
      body,
      cta,
      hashtags,
      text: copy,
      tag,
      source: source || undefined,
      confidence: Number.isFinite(confidence) ? confidence : undefined,
    });
  });

  return { ok: posts.length > 0 && dropped.length === 0, posts, dropped, errors };
}

export type Coverage = Record<string, { label: string; total: number; byJourney: Record<string, number> }>;

export type RenderedPosts = {
  /** The copy alone, grouped by channel. What gets pasted. */
  publish: string;
  /** The same copy with channel, journey and tag on every line. What gets read and shipped in the report. */
  annotated: string;
  coverage: Coverage;
  /** Required channels with nothing on them, with the question the owner is asked. */
  missing: Array<{ channel: string; label: string; question: string }>;
  questions: string[];
};

/**
 * Builds the two views and the coverage map. A channel the funnel needs and that has no post
 * is named with a question instead of being left out silently.
 */
export function renderPosts(posts: CleanPost[], facts: { brandName: string; link?: string }): RenderedPosts {
  const coverage: Coverage = {};
  for (const post of posts) {
    const row = coverage[post.channel.key] ?? { label: post.channel.label, total: 0, byJourney: {} as Record<string, number> };
    coverage[post.channel.key] = row;
    row.total += 1;
    row.byJourney[post.journey] = (row.byJourney[post.journey] ?? 0) + 1;
  }

  const byChannel = new Map<string, CleanPost[]>();
  for (const post of posts) {
    const key = post.channel.key;
    byChannel.set(key, [...(byChannel.get(key) ?? []), post]);
  }

  const publishParts: string[] = [];
  const annotatedParts: string[] = [];

  for (const [key, group] of byChannel) {
    const label = group[0]?.channel.label ?? key;
    publishParts.push(`# ${label}`);
    annotatedParts.push(`# ${label}`);
    group.forEach((post, i) => {
      publishParts.push(`${i + 1}. ${post.text}`);
      const tagLine =
        post.tag === "FACT"
          ? `FACT — مصدر: ${post.source}`
          : post.tag === "ASSUMPTION"
            ? `ASSUMPTION — ثقة ${post.confidence}٪`
            : "INFERENCE";
      annotatedParts.push(`${i + 1}. ${post.text}`);
      annotatedParts.push(`— [قناة: ${post.channel.label}] [رحلة: ${post.journey}] · ${tagLine}`);
    });
  }

  if (facts.link) {
    publishParts.push(`# رابط الطلب\n${facts.link}`);
    annotatedParts.push(`# رابط الطلب\n${facts.link} — من المتجر، مش من الموديل`);
  }

  const missing = requiredChannelGaps(coverage);
  return {
    publish: publishParts.join("\n\n"),
    annotated: [`# ${facts.brandName} — بوستات جاهزة للنشر`, ...annotatedParts].join("\n\n"),
    coverage,
    missing,
    questions: missing.map((m) => `${m.label}: ${m.question}`),
  };
}

function requiredChannelGaps(coverage: Coverage): RenderedPosts["missing"] {
  const gaps: RenderedPosts["missing"] = [];
  for (const channel of CHANNELS) {
    if (!channel.required) continue;
    if ((coverage[channel.key]?.total ?? 0) > 0) continue;
    gaps.push({
      channel: channel.key,
      label: channel.label,
      question: `مفيش ولا بوست على «${channel.label}» — إيه أول حاجة تحب تنزلها عليه؟`,
    });
  }
  return gaps;
}
