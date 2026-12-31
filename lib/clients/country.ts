// The country a client is in, as the column keeps it.
//
// `clients.country` is an ISO code of two letters (`clients_country_check`), and the field on the screen is
// free text: a merchant typed «Egypt» and the database refused the row with a message naming the
// constraint — a sentence about `clients_country_check` shown to a person who typed her own country.
//
// The code is what the column takes; the name is what the screen shows. Both are accepted here, and a value
// that is neither is refused by name before the write.
export const COUNTRIES: Array<{ code: string; label: string }> = [
  { code: "EG", label: "مصر" },
  { code: "SA", label: "السعودية" },
  { code: "AE", label: "الإمارات" },
  { code: "KW", label: "الكويت" },
  { code: "QA", label: "قطر" },
  { code: "BH", label: "البحرين" },
  { code: "OM", label: "عُمان" },
  { code: "JO", label: "الأردن" },
  { code: "MA", label: "المغرب" },
  { code: "TN", label: "تونس" },
  { code: "DZ", label: "الجزائر" },
  { code: "IQ", label: "العراق" },
  { code: "LY", label: "ليبيا" },
  { code: "SD", label: "السودان" },
  { code: "YE", label: "اليمن" },
  { code: "LB", label: "لبنان" },
  { code: "PS", label: "فلسطين" },
  { code: "TR", label: "تركيا" },
  { code: "US", label: "الولايات المتحدة" },
  { code: "GB", label: "بريطانيا" },
  { code: "DE", label: "ألمانيا" },
  { code: "FR", label: "فرنسا" },
];

/** The English names a person may type, and the code each one means. */
const ENGLISH: Record<string, string> = {
  egypt: "EG",
  "saudi arabia": "SA",
  ksa: "SA",
  "united arab emirates": "AE",
  uae: "AE",
  kuwait: "KW",
  qatar: "QA",
  bahrain: "BH",
  oman: "OM",
  jordan: "JO",
  morocco: "MA",
  tunisia: "TN",
  algeria: "DZ",
  iraq: "IQ",
  libya: "LY",
  sudan: "SD",
  yemen: "YE",
  lebanon: "LB",
  palestine: "PS",
  turkey: "TR",
  "united states": "US",
  usa: "US",
  "united kingdom": "GB",
  uk: "GB",
  germany: "DE",
  france: "FR",
};

/**
 * A country as the column stores it: two capital letters. Empty means «not stated» and stays null; a name
 * the list knows becomes its code; anything else is `"bad"`, refused by name instead of by the database.
 */
export function countryCode(value: unknown): string | null | "bad" {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return "bad";
  const raw = value.trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();
  if (/^[A-Z]{2}$/.test(upper)) {
    return COUNTRIES.some((country) => country.code === upper) ? upper : "bad";
  }
  const byLabel = COUNTRIES.find((country) => country.label === raw);
  if (byLabel) return byLabel.code;
  const byEnglish = ENGLISH[raw.toLowerCase()];
  return byEnglish ?? "bad";
}

/** The Arabic name of a stored code, for a screen that prints it. */
export function countryLabel(code: string | null | undefined): string {
  const found = COUNTRIES.find((country) => country.code === String(code ?? "").toUpperCase());
  return found?.label ?? String(code ?? "");
}
