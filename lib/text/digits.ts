// One number, one shape.
//
// The store's own copy says ٦٩٩ and ١٣٠٠ in Arabic-Indic digits, and the model mixes those with
// "14 يوم" in the same paragraph. A reader sees the mismatch as carelessness, so output shown to
// people goes through here: Latin digits become Arabic-Indic, and the text reads as one voice.
const LATIN = "0123456789";
const ARABIC = "٠١٢٣٤٥٦٧٨٩";

export function toArabicDigits(text: string): string {
  return text.replace(/[0-9]/g, (d) => ARABIC[LATIN.indexOf(d)] ?? d);
}
