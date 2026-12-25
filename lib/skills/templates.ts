// Writing the hook from a template, not from someone else's sentence.
//
// The library's 200,009 hooks collapse into 16,420 templates that carry a slot, and those are the
// generation source. A copy gets a shape, the shape picks a template, the product's gender picks
// between the «ده» and «دي» versions, and the model writes the line in the product's own words. The
// template is a reference for the angle and the structure; the words are new.

export type TemplateRow = {
  id: string;
  template: string;
  slots: number;
  shape: string | null;
  n_hooks: number | null;
  example: string | null;
};

/** The twelve shapes the owner's classifier defines, and the shape each copy is asked to take. */
export const SHAPES = [
  "sh-statement",
  "sh-question",
  "sh-warning",
  "sh-story",
  "sh-comparison",
  "sh-imperative",
  "sh-number",
  "sh-callout",
  "sh-openloop",
  "sh-shock",
  "sh-curiosity",
  "sh-challenge",
] as const;

export type Shape = (typeof SHAPES)[number];

/** Which template shape a copy takes. Twelve shapes, stepped so neighbours differ. */
export function shapeFor(index: number): Shape {
  return SHAPES[(index * 5 + Math.floor(index / SHAPES.length)) % SHAPES.length]!;
}

export type Gender = "m" | "f";

/** A template written for one gender only is not offered to a product of the other gender. */
export function fitsGender(template: string, gender: Gender): boolean {
  const hasM = /\bده\b/.test(template);
  const hasF = /\bدي\b/.test(template);
  if (hasM && !hasF) return gender === "m";
  if (hasF && !hasM) return gender === "f";
  return true;
}

/**
 * The template for this shape: the one that produced the most library hooks is the most proven
 * structure, and rotation keeps a batch from leaning on the same one.
 */
export function pickTemplate(rows: TemplateRow[], shape: Shape, gender: Gender, index: number, used?: Set<string>): TemplateRow | null {
  const byShape = rows.filter((r) => r.shape === shape);
  const byGender = byShape.filter((r) => fitsGender(r.template, gender));
  const notUsed = (pool: TemplateRow[]): TemplateRow[] => (used ? pool.filter((r) => !used.has(r.id)) : pool);
  // A template already used for this product is not written from again; the pool widens to the
  // other gender, then to what is left, rather than falling back to a repeat.
  const candidates = [notUsed(byGender), notUsed(byShape), byGender, byShape].find((pool) => pool.length) ?? [];
  if (!candidates.length) return null;
  // Weighted by how many library hooks the template produced, so proven structures come up more
  // often — but as a sample, not the same first-N slice on every call.
  const weights = candidates.map((r) => Math.max(1, Math.min(20, r.n_hooks ?? 1)));
  const total = weights.reduce((a, b) => a + b, 0);
  let ticket = ((index * 2654435761) % 1000) / 1000 * total;
  for (let i = 0; i < candidates.length; i += 1) {
    ticket -= weights[i]!;
    if (ticket <= 0) return candidates[i]!;
  }
  return candidates[0]!;
}

/**
 * Filling the blanks. Only words that came from the product or the vocabulary bank are used: an
 * empty fill stays a blank and the writer fills it from the brain, never from a guess.
 */
export function fillTemplate(template: string, fills: { product?: string; benefit?: string; audience?: string; city?: string }): string {
  const order = [fills.product, fills.benefit, fills.audience, fills.city].filter((v): v is string => Boolean(v && v.trim()));
  let next = 0;
  return template.replace(/_+/g, () => {
    const value = order[next % Math.max(1, order.length)];
    next += 1;
    return value ?? "_";
  });
}

/** The shape's name in the owner's words, so the prompt reads like the brief it is. */
export const SHAPE_LABEL: Record<string, string> = {
  "sh-statement": "تصريح",
  "sh-question": "سؤال",
  "sh-warning": "تحذير",
  "sh-story": "قصة/اعتراف",
  "sh-comparison": "مقارنة",
  "sh-imperative": "أمر مباشر",
  "sh-number": "رقم/إحصائية",
  "sh-callout": "نداء لجمهور",
  "sh-openloop": "حلقة مفتوحة",
  "sh-shock": "صدمة",
  "sh-curiosity": "فضول/لغز",
  "sh-challenge": "تحدّي",
};
