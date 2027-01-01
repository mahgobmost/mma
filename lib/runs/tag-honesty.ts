// الوسم والدرجة بيتحسبوا من **محتوى** المخرج، مش من شكله.
//
// كان الوسم بياخده الموديل زي ما هو، والدرجة بتيجي من المحكّم على المخرج كـ«موجود». النتيجة اللي شافها
// المستخدم: جملة «بيانات السوق والجمهور والمنافسين غير متوفرة» متوسومة `FACT` بثقة ١٠٠٪ ومصدرها
// `company.brand_name` — يعني كلام عن **غياب** البيانات معروض كأنه حقيقة من الحقل ده. ومرحلة مخرجها
// «معنديش بيانات» خدت ١٠/١٠.
//
// الوسم الغلط أسوأ من مفيش وسم، والدرجة اللي بتدي إحساس كاذب بالجودة أسوأ من مفيش درجة. القاعدتين هنا:
//   • ادعاء عن الغياب مايتوسمش `FACT` أبدًا.
//   • مخرج فاضي أو «مفيش بيانات» مايتحسبش نجاح، مهما كان المحكّم قال.

const ABSENCE = [
  /غير\s+متوفر/,
  /غير\s+متاح/,
  /غير\s+معروف/,
  /غير\s+محدد/,
  /مش\s+متوفر/,
  /مش\s+متاح/,
  /مش\s+معروف/,
  /مش\s+محدد/,
  /لا\s+توجد\s+بيانات/,
  /لا\s+يوجد\s+بيانات/,
  /مفيش\s+بيانات/,
  /معنديش\s+بيانات/,
  /معندناش\s+بيانات/,
  /بدون\s+بيانات/,
  /لا\s+أملك\s+بيانات/,
  /not\s+available/i,
  /no\s+data/i,
  /unknown/i,
  /insufficient\s+(data|information)/i,
];

/** الجملة بتقول «معنديش» — مش بتقول حاجة عن البراند. */
export function saysItIsMissing(value: unknown): boolean {
  const text = typeof value === "string" ? value : value === null || value === undefined ? "" : JSON.stringify(value);
  const clean = (text ?? "").trim();
  if (!clean) return false;
  return ABSENCE.some((re) => re.test(clean));
}

const TAGS = new Set(["FACT", "INFERENCE", "ASSUMPTION", "MISSING"]);

/**
 * الوسم اللي بيتكتب فعلًا. `FACT` على جملة عن الغياب بيتهبط لـ`MISSING`؛ الباقي بيتسيب زي ما هو،
 * والوسم اللي مش معروف بيبقى `INFERENCE` (نفس سلوك `planBrainWrites` قبل كده).
 */
export function honestTag(value: unknown, tag: unknown): string {
  const asked = typeof tag === "string" && TAGS.has(tag) ? tag : "INFERENCE";
  if (asked === "FACT" && saysItIsMissing(value)) return "MISSING";
  return asked;
}

export type ScorableOutput = { summary?: unknown; facts?: unknown; claims?: unknown; missing_information?: unknown };

const listSize = (value: unknown): number => (Array.isArray(value) ? value.length : 0);
const textOf = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/**
 * هل المخرج ده فيه شغل فعلًا؟ مخرج من غير جسم ومن غير ولا ادعاء، أو جسمه «مفيش بيانات» ومن غير ادعاء،
 * مش شغل — والدرجة بتاعته بتفضل `null` (مش مسجّلة) بدل رقم بيدي إحساس كاذب بالجودة.
 */
export function hasRealContent(output: ScorableOutput | null | undefined): boolean {
  if (!output) return false;
  const claims = listSize(output.facts) + listSize(output.claims);
  const body = textOf(output.summary);
  if (claims > 0) return true;
  if (!body) return false;
  return !saysItIsMissing(body);
}
