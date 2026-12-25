// Six layers over the same context, each reading the one before it.
//
// The owner's rule: no layer starts from zero. So a layer's prompt is built from the layers
// that came before it, and asking for a layer before the one above it exists is refused with
// the name of what is missing — not quietly filled with the model's own guess.

export type LayerKey =
  | "market_research"
  | "brand_strategy"
  | "positioning_messaging"
  | "communication_strategy"
  | "content_strategy"
  | "creative_strategy";

export type Layer = { key: LayerKey; title: string; asks: string; produces: string };

export const LAYERS: Layer[] = [
  { key: "market_research", title: "بحث السوق والجمهور", asks: "مين السوق والجمهور، وإيه اللي بيحكم قراره؟", produces: "شرائح · آلام · رغبات · اعتراضات · منافسين" },
  { key: "brand_strategy", title: "استراتيجية البراند", asks: "البراند بيقف فين، وبإيه؟", produces: "وعد · شخصية · أسباب تصديق · ما لا يفعله" },
  { key: "positioning_messaging", title: "التموضع والرسائل", asks: "إيه التموضع الواحد والرسالة الأساسية؟", produces: "تموضع · رسالة · رسائل مساندة · نبرة" },
  { key: "communication_strategy", title: "استراتيجية التواصل", asks: "نوصل الرسالة إزاي وعلى أي قنوات وبأي تسلسل؟", produces: "قنوات · تسلسل · hooks لكل قناة · مراحل الرحلة" },
  { key: "content_strategy", title: "استراتيجية المحتوى", asks: "إيه المحتوى وأي أنواعه وبأي إيقاع؟", produces: "أعمدة محتوى · أنواع · تقويم · معايير قبول" },
  { key: "creative_strategy", title: "استراتيجية الكريتيف", asks: "إيه الشكل والإعلان اللي بيحمل الرسالة؟", produces: "أنجلز · هوكات · إطارات بصرية · اختبارات" },
];

export function layerIndex(key: LayerKey): number {
  return LAYERS.findIndex((l) => l.key === key);
}

export function missingPrerequisites(key: LayerKey, done: LayerKey[]): LayerKey[] {
  const index = layerIndex(key);
  if (index < 0) return [];
  return LAYERS.slice(0, index).map((l) => l.key).filter((k) => !done.includes(k));
}

export function buildLayerPrompt(key: LayerKey, evidence: Array<{ layer: LayerKey; text: string }>, brain: Array<{ field: string; value: string }>, product: string): { system: string; prompt: string } {
  const layer = LAYERS.find((l) => l.key === key);
  const earlier = evidence.filter((e) => layerIndex(e.layer) < layerIndex(key));
  const system = [
    "انت استراتيجي تسويق. بتشتغل طبقة واحدة في سلسلة، وبتقرا اللي قبلها.",
    "ممنوع تخترع رقم أو اسم مش في الأدلة. اللي مش متأكد منه تقوله صريح.",
    "المخرج بالعامية المصرية، من غير فصحى، وبمصدر لكل ادعاء.",
  ].join("\n");
  const prompt = [
    `المنتج: ${product}`,
    `الطبقة المطلوبة: ${layer?.title ?? key} — ${layer?.asks ?? ""}`,
    `بتنتج: ${layer?.produces ?? ""}`,
    "",
    "أدلة البرين:",
    brain.length ? brain.map((b) => `- ${b.field}: ${b.value.slice(0, 200)}`).join("\n") : "(مفيش)",
    "",
    "الطبقات اللي قبلها:",
    earlier.length ? earlier.map((e) => `## ${e.layer}\n${e.text.slice(0, 1500)}`).join("\n\n") : "(مفيش — دي أول طبقة)",
    "",
    "اكتب مخرج الطبقة بس، بلا مقدمات.",
  ].join("\n");
  return { system, prompt };
}
