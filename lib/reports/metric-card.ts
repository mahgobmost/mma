// كارت الرقم في التقارير: العرض اللي بيشيل أرقام المتجر الحقيقية.
//
// اتقاس على `/reports/sales`: «18,129,711 ج.م» عرضه **173px** جوه خانة **120px** — الرقم بيطلع برّه الكارت
// وبيخشّ في اللي جنبه، و«3,814,138 ج.م» عرضه 173px جوه 120px كمان. الرقم والوحدة مربوطين بمسافة غير فاصلة
// (`lib/money/format.ts`، قرار مقصود عشان ما يتقسموش على سطرين على الموبايل)، فالسلسلة بتتعامل ككلمة واحدة
// ومفيش لفّ ينقذها.
//
// فالكارت بيوسّع، والخط بيصغّر شوية، ومفيش قص: الرقم هو المعلومة.
//
// الأرقام هنا من القياس مش من التخمين: 173px عند 24px لسلسلة من 14 حرف → ~12.4px للحرف عند 24px،
// وبنتعامل معاها خطيًا مع حجم الخط.
export const METRIC_CARD_MIN_WIDTH = 220;
/** `--text-lg` في `globals.css`. */
export const METRIC_VALUE_FONT_PX = 20;
/** الحشو الأفقي للكارت (يمين + شمال). */
export const METRIC_CARD_PADDING_PX = 32;
/** عرض الحرف عند 24px، مقيس على «18,129,711 ج.م» = 173px / 14 حرف. */
const MEASURED_CHAR_PX_AT_24 = 173 / 14;

/** عرض نص الرقم عند حجم خط الكارت، بمقياس القياس اللي فوق. */
export function metricTextWidth(text: string): number {
  return Math.round(text.length * MEASURED_CHAR_PX_AT_24 * (METRIC_VALUE_FONT_PX / 24));
}

/** أوسع سلسلة بندعمها: ٩ خانات + الفواصل + الوحدة. */
export const WIDEST_METRIC_TEXT = "999,999,999 ج.م";

export function metricCardFits(text: string = WIDEST_METRIC_TEXT): boolean {
  return metricTextWidth(text) <= METRIC_CARD_MIN_WIDTH - METRIC_CARD_PADDING_PX;
}
