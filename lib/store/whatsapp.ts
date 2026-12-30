// The one place a store's phone number becomes a WhatsApp link.
//
// A merchant types her number the way she says it out loud: «01012345678», «+20 101 234 5678», or with
// spaces and dashes. WhatsApp wants the international form with no punctuation, so the digits are
// cleaned here once, and an empty number produces no link at all rather than a chat with nobody.
const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/g;

/** A merchant typing on an Arabic keyboard writes ٠١٠١٢٣٤٥٦٧٨ — those are digits, not punctuation. */
function latinDigits(text: string): string {
  return text.replace(ARABIC_INDIC, (digit) => {
    const code = digit.charCodeAt(0);
    const base = code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - base);
  });
}

export function waNumber(raw: string | null | undefined): string {
  const digits = latinDigits(raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("20")) return digits;
  if (digits.startsWith("0")) return `20${digits.slice(1)}`;
  return digits.length === 10 ? `20${digits}` : digits;
}

/** A chat with the shop about one order, or null when the shop published no number. */
export function orderChatLink(raw: string | null | undefined, number: string): string | null {
  const to = waNumber(raw);
  if (!to) return null;
  return `https://wa.me/${to}?text=${encodeURIComponent(`أوردر رقم ${number}`)}`;
}
