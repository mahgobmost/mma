// The channels and journey stages a message can go out on, in one place.
//
// Two things used the same list and could drift: the stage contract that tells an agent how
// to tag its output, and the code that builds a channel-ready post. A channel added in one
// and not the other is a message with nowhere to go, so both read this file.

export type ChannelKey = "meta" | "instagram" | "tiktok" | "google" | "email" | "whatsapp" | "sms" | "landing" | "call" | "dm";

export type Channel = {
  key: ChannelKey;
  label: string;
  /** Longest a single post may be on this channel, in characters. */
  maxChars: number;
  /** How many hashtags the channel takes. 0 means none. */
  hashtags: number;
  /** Whether a link may sit in the post itself. */
  linkAllowed: boolean;
  /** A channel the cash-on-delivery funnel cannot run without. */
  required: boolean;
};

export const CHANNELS: Channel[] = [
  { key: "meta", label: "ميتا", maxChars: 500, hashtags: 0, linkAllowed: true, required: true },
  { key: "instagram", label: "إنستجرام", maxChars: 2200, hashtags: 8, linkAllowed: false, required: true },
  { key: "tiktok", label: "تيك توك", maxChars: 150, hashtags: 4, linkAllowed: false, required: true },
  { key: "google", label: "جوجل", maxChars: 90, hashtags: 0, linkAllowed: false, required: false },
  { key: "email", label: "إيميل", maxChars: 2000, hashtags: 0, linkAllowed: true, required: false },
  { key: "whatsapp", label: "واتساب", maxChars: 500, hashtags: 0, linkAllowed: true, required: true },
  { key: "sms", label: "SMS", maxChars: 160, hashtags: 0, linkAllowed: true, required: false },
  { key: "landing", label: "لاندنج", maxChars: 2000, hashtags: 0, linkAllowed: true, required: false },
  { key: "call", label: "مكالمة", maxChars: 700, hashtags: 0, linkAllowed: false, required: false },
  { key: "dm", label: "DM", maxChars: 500, hashtags: 0, linkAllowed: true, required: false },
];

/** The journey, in the owner's own order: from someone who does not know the problem to a repeat buyer. */
export const JOURNEYS = ["غير واعي", "واعي بالمشكلة", "واعي بالحل", "واعي بالمنتج", "الأكثر وعيًا", "عميل", "عميل متكرر"] as const;

export type Journey = (typeof JOURNEYS)[number];

const normalise = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** A channel by its key or by the name the owner writes ("انستجرام" and "إنستجرام" both land). */
export function channelOf(value: string): Channel | undefined {
  const needle = normalise(String(value ?? "")).replace(/[أإآ]/g, "ا").replace(/ى/g, "ي");
  if (!needle) return undefined;
  return CHANNELS.find((c) => {
    const key = normalise(c.key);
    const label = normalise(c.label).replace(/[أإآ]/g, "ا").replace(/ى/g, "ي");
    return key === needle || label === needle;
  });
}

export function isJourney(value: string): boolean {
  const needle = normalise(String(value ?? ""));
  return JOURNEYS.some((j) => normalise(j) === needle);
}

/** The journey as written in the list, so a post never carries a spelling of its own. */
export function journeyOf(value: string): Journey | undefined {
  const needle = normalise(String(value ?? ""));
  return JOURNEYS.find((j) => normalise(j) === needle);
}

/** The tag an output line must carry, built from the list so it cannot go stale. */
export const channelTagLine = `[قناة: ${CHANNELS.map((c) => c.label).join(" | ")}]`;
export const journeyTagLine = `[رحلة: ${JOURNEYS.join(" | ")}]`;
