// النص والادعاءات بيقولوا نفس الحاجة بوسمين مختلفين.
//
// المخرج كان بيكتب في النص `[FACT: products.products]` وفي قايمة الادعاءات نفس المحتوى «استنتاج 40% من غير
// مصدر». الوسم المطبوع جوه الجملة بيقراه التاجر كأنه الحقيقة، والادعاءات هي اللي بتتحسب — فالاتنين لازم
// يتقالوا بوسم واحد: الوسم النهائي بعد المراجعة هو اللي بيتطبع في النص.
import type { Claim } from "./claims";

const norm = (value: string): string => value.trim();

/**
 * بيمشي على النص ويستبدل وسم كل إشارة `[TAG: field]` بالوسم النهائي للادعاء اللي مصدره الحقل ده.
 * الإشارة اللي مالهاش ادعاء مقابل بتفضل زي ما هي — مانخترعش حكم على حاجة مش موجودة.
 */
export function rewriteInlineTags(text: string, claims: Claim[]): string {
  if (!text) return text;
  const byField = new Map<string, string>();
  for (const claim of claims) {
    const source = typeof claim.source === "string" ? norm(claim.source) : "";
    const tag = typeof claim.tag === "string" ? claim.tag : "";
    if (source && tag) byField.set(source, tag);
  }
  if (byField.size === 0) return text;
  return text.replace(/\[(FACT|INFERENCE|ASSUMPTION|MISSING)\s*:\s*([a-z0-9_.]+)\s*\]/gi, (whole, _tag, field) => {
    const final = byField.get(String(field)) ?? byField.get(String(field).toLowerCase());
    return final ? `[${final}: ${field}]` : whole;
  });
}
