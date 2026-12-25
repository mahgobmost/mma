// Which variant won, and whether the numbers are enough to say so.
//
// A conversion rate on 12 impressions is noise. So a verdict has three answers: a winner, no
// winner yet (not enough data), and a tie. Nothing here is typed by hand: it is computed from
// impressions and conversions the variants recorded.

export type Variant = { label: string; impressions: number; conversions: number };
export type Scored = { label: string; impressions: number; conversions: number; rate: number | null };
export type Verdict = { status: "winner" | "not_enough_data" | "tie"; winner: string | null; detail: string; variants: Scored[] };

export const MIN_IMPRESSIONS_PER_VARIANT = 100;

export function rate(impressions: number, conversions: number): number | null {
  if (!Number.isFinite(impressions) || impressions <= 0) return null;
  if (!Number.isFinite(conversions) || conversions < 0) return null;
  return Math.round((conversions / impressions) * 10000) / 100;
}

export function scoreExperiment(variants: Variant[]): Verdict {
  const scored: Scored[] = variants.map((v) => ({ ...v, rate: rate(v.impressions, v.conversions) }));
  const usable = scored.filter((v) => v.rate !== null);

  if (usable.length < 2) {
    return { status: "not_enough_data", winner: null, detail: "محتاج نسختين على الأقل وفيهم مشاهدات.", variants: scored };
  }
  const thin = usable.filter((v) => v.impressions < MIN_IMPRESSIONS_PER_VARIANT);
  if (thin.length > 0) {
    return {
      status: "not_enough_data",
      winner: null,
      detail: `مفيش حكم لسه: ${thin.map((v) => `${v.label} عندها ${v.impressions}`).join(" · ")} مشاهدة، والحد ${MIN_IMPRESSIONS_PER_VARIANT}.`,
      variants: scored,
    };
  }

  const sorted = [...usable].sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
  const top = sorted[0];
  const second = sorted[1];
  if (!top || !second) return { status: "not_enough_data", winner: null, detail: "مفيش نسختين.", variants: scored };
  if (top.rate === second.rate) {
    return { status: "tie", winner: null, detail: `النسختين بنفس المعدل (${top.rate}%).`, variants: scored };
  }
  return {
    status: "winner",
    winner: top.label,
    detail: `${top.label} أعلى: ${top.rate}% مقابل ${second.rate}% لـ${second.label} (فرق ${Math.round(((top.rate ?? 0) - (second.rate ?? 0)) * 100) / 100} نقطة).`,
    variants: scored,
  };
}
