// Each channel gets the shape it is actually read in, from the merchant's own words.
//
// One message pasted nine times is not distribution: an email opens with a subject, an SMS is one line
// with a link, a DM reads like a person, a call is a script with the objections the buyer will raise,
// and a landing page is a headline with bullets and a button. This module reshapes the merchant's own
// hook, body and call to action into those forms and fits each one inside its channel's limits — it
// never writes a claim she did not make, and where a channel needs material she has not given (the
// answers to objections), it asks for it instead of inventing it.
import { CHANNELS, type Channel } from "../distribution";

export type ShapeInput = {
  hook: string;
  body: string;
  cta: string;
  hashtags: string[];
  link?: string;
  brand: string;
};

export type Shaped = {
  channel: string;
  /** What the form asks for, in the merchant's words. */
  hook: string;
  body: string;
  cta: string;
  hashtags: string[];
  /** The same, as it will read on the channel. */
  preview: string;
  /** Material this channel needs and the merchant has not given. */
  needs: string[];
};

const clean = (value: string) => value.trim().replace(/[ \t]+/g, " ");

/** Cut at a word boundary, never mid-word, and say it was cut. */
export function fit(text: string, max: number): string {
  const source = clean(text);
  if (source.length <= max) return source;
  const room = Math.max(0, max - 1);
  const cut = source.slice(0, room);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.5 ? cut.slice(0, at) : cut).trimEnd()}…`;
}

const sentences = (text: string): string[] =>
  clean(text)
    .split(/(?<=[.!؟])\s+|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);

const channelOf = (key: string): Channel | undefined => CHANNELS.find((c) => c.key === key);

export function shapeFor(key: string, input: ShapeInput): Shaped {
  const channel = channelOf(key);
  const max = channel?.maxChars ?? 2000;
  const hook = clean(input.hook);
  const body = clean(input.body);
  const cta = clean(input.cta);
  const tags = input.hashtags.filter(Boolean).slice(0, channel?.hashtags ?? 0);
  const link = channel?.linkAllowed ? (input.link ?? "").trim() : "";
  const tagLine = tags.join(" ");

  if (key === "email") {
    const subject = fit(hook || `${input.brand}`, 70);
    const intro = `أهلًا،\n${body}`;
    return { channel: key, hook: subject, body: intro, cta, hashtags: [], preview: `الموضوع: ${subject}\n\n${intro}\n\n${cta}${link ? `\n${link}` : ""}`, needs: [] };
  }

  if (key === "sms") {
    const room = max - (link ? link.length + 1 : 0);
    const line = fit(`${hook}${hook && body ? " — " : ""}${body}`, Math.max(20, room));
    return { channel: key, hook: line, body: "", cta: "", hashtags: [], preview: `${line}${link ? ` ${link}` : ""}`, needs: [] };
  }

  if (key === "whatsapp" || key === "dm") {
    const opener = "مساء الخير 👋";
    const personal = fit(`${hook}. ${body}`, max - 80);
    return { channel: key, hook: opener, body: personal, cta, hashtags: [], preview: `${opener}\n${personal}\n${cta}${link ? `\n${link}` : ""}`, needs: [] };
  }

  if (key === "call") {
    const opener = `السلام عليكم، أنا من ${input.brand}. ${hook}`;
    const pitch = body;
    const close = cta;
    return {
      channel: key,
      hook: fit(opener, 220),
      body: pitch,
      cta: close,
      hashtags: [],
      preview: [
        `الافتتاحية: ${fit(opener, 220)}`,
        `العرض: ${pitch}`,
        `الإغلاق: ${close}`,
        "الاعتراضات — اكتبي ردودك انت (مش بنخترعها):",
        "• «غالية» → …",
        "• «هستشير حد» → …",
        "• «مش متأكدة من الجودة» → …",
      ].join("\n"),
      needs: ["رد الاعتراض «غالية»", "رد الاعتراض «هستشير حد»", "رد الاعتراض «مش متأكدة من الجودة»"],
    };
  }

  if (key === "landing") {
    const headline = fit(hook, 70);
    const bullets = sentences(body).slice(0, 4).map((line) => `• ${fit(line, 90)}`);
    return {
      channel: key,
      hook: headline,
      body: bullets.join("\n"),
      cta,
      hashtags: [],
      preview: [headline, "", ...bullets, "", `[ ${cta} ]`].join("\n"),
      needs: [],
    };
  }

  if (key === "google") {
    // 90 characters is the whole ad: the hook carries it, and the call to action only if it fits.
    const line = fit(`${hook}${body ? ` — ${body}` : ""}`, max);
    return { channel: key, hook: line, body: "", cta: "", hashtags: [], preview: line, needs: [] };
  }

  // meta · instagram · tiktok: hook, then the body, then the call, then the hashtags the channel takes.
  const parts = [hook, body, cta, tagLine].filter(Boolean);
  const text = fit(parts.join("\n\n"), max);
  return { channel: key, hook, body, cta, hashtags: tags, preview: text, needs: [] };
}
