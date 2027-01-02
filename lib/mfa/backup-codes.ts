// الرموز الاحتياطية: ٨ رموز، كل واحد بيتقبل **مرة واحدة**، ومحفوظ بصمة مش نص.
//
// الشكل: ١٠ حروف من أبجدية من غير الحروف اللي بتتلخبط في القراية (I L O U) ومن غير الأرقام اللي
// بتتشابه معاها (0 1)، مقسومين 5-5 عشان تتنقل من ورقة بسهولة. ١٠ حروف × 5 بت = ٥٠ بت عشوائية،
// يعني التخمين مش عملي، والبصمة مفتاحها سر الخادم فحتى نسخة مسروقة من القاعدة مش بتفك الرموز.

export const BACKUP_CODE_COUNT = 8;
export const BACKUP_CODE_LENGTH = 10;
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

export function newBackupCodes(count = BACKUP_CODE_COUNT, randomBytes: (size: number) => Uint8Array = defaultRandom): string[] {
  const codes = new Set<string>();
  // الحلقة بتلف لحد ما يبقى عندنا العدد المطلوب رموز مختلفة — التكرار في مجموعة من ٨ بيخلّي رمز
  // واحد يحرق اتنين.
  while (codes.size < count) codes.add(newBackupCode(randomBytes));
  return [...codes];
}

export function newBackupCode(randomBytes: (size: number) => Uint8Array = defaultRandom): string {
  const bytes = randomBytes(BACKUP_CODE_LENGTH);
  let raw = "";
  for (let i = 0; i < BACKUP_CODE_LENGTH; i += 1) raw += ALPHABET[(bytes[i] ?? 0) % ALPHABET.length];
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
}

/** الشكل اللي بيتخزن ويقارن: حروف كبيرة من غير شرطات ولا مسافات. */
export function normalizeBackupCode(input: string): string {
  return String(input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** رمز احتياطي شكله صح؟ (قبل ما ندور في القاعدة أصلًا). */
export function looksLikeBackupCode(input: string): boolean {
  const clean = normalizeBackupCode(input);
  if (clean.length !== BACKUP_CODE_LENGTH) return false;
  return [...clean].every((char) => ALPHABET.includes(char));
}

function defaultRandom(size: number): Uint8Array {
  const buffer = new Uint8Array(size);
  crypto.getRandomValues(buffer);
  return buffer;
}
