// Profit per placed order, at each candidate price — and the caveat that keeps it honest.
//
// A COD business does not keep the order's price. It keeps the price minus product, shipping and the
// share of parcels that come back, and only on the parcels that arrive. So the number that decides a
// price is not margin at the sticker, it is contribution per *placed* order:
//
//     contribution = (price − cost per delivered parcel) × delivery rate
//
// That is the same arithmetic as the ad ceiling in `lib/cod/engine.ts`, read the other way round: there
// the price was given and the affordable ad was the question; here the ad is not in the sum and the
// price is the variable.
//
// What this module refuses to do is pick a price. A higher price earns more per parcel and sells fewer
// parcels, and nobody here knows the second half of that. So it prints the ladder, names the best
// contribution, and says plainly that this is not a price recommendation until the owner supplies
// their own estimate of how demand moves with price.

import { roundMoney } from "../money/round";
export type LadderInput = {
  /** The price on the shelf today. The ladder is built around it. */
  price: number | null;
  /** Product cost per parcel. */
  cost: number | null;
  shipping: number | null;
  returnCost: number | null;
  /** Delivery rate in percent, from the COD report. Null means it is not measured. */
  deliveryRate: number | null;
  /** How many price points on each side of today's price. */
  steps?: number;
  /** How far apart, as a fraction of the price (0.05 = 5%). */
  stepPercent?: number;
};

export type Point = {
  price: number;
  changePercent: number;
  costPerDelivered: number | null;
  marginPerDelivered: number | null;
  contributionPerPlaced: number | null;
  note: string;
};

export type Ladder = {
  points: Point[];
  best: Point | null;
  /** What the numbers cannot say, named. */
  missing: Array<{ what: string; reason: string }>;
  /** The sentence that stops this being read as a price recommendation. */
  caveat: string;
};

function round(value: number): number {
  return roundMoney(value);
}

export function priceLadder(input: LadderInput): Ladder {
  const steps = Math.max(1, Math.min(5, Math.floor(input.steps ?? 2)));
  const stepPercent = input.stepPercent && input.stepPercent > 0 ? input.stepPercent : 0.05;
  const missing: Ladder["missing"] = [];

  if (input.price === null || !Number.isFinite(input.price) || input.price <= 0) {
    missing.push({ what: "سعر المنتج", reason: "البراند برين مش قايل سعر، فمفيش سلّم سعر يتبني" });
    return { points: [], best: null, missing, caveat: CAVEAT };
  }
  if (input.cost === null) missing.push({ what: "تكلفة المنتج", reason: "من غير التكلفة مفيش هامش يتحسب" });
  if (input.shipping === null) missing.push({ what: "تكلفة الشحن", reason: "الشحن جزء من تكلفة كل شحنة" });
  if (input.deliveryRate === null) {
    missing.push({ what: "نسبة التسليم", reason: "مش متقاسة — والمساهمة لكل أوردر مسجّل = الهامش × نسبة التسليم" });
  }

  const costPerDelivered =
    input.cost !== null && input.shipping !== null ? round(input.cost + input.shipping) : null;

  const points: Point[] = [];
  for (let index = -steps; index <= steps; index += 1) {
    const price = round(input.price * (1 + index * stepPercent));
    if (price <= 0) continue;
    const changePercent = round((price / input.price - 1) * 100);
    const marginPerDelivered = costPerDelivered === null ? null : round(price - costPerDelivered);
    const contributionPerPlaced =
      marginPerDelivered === null || input.deliveryRate === null ? null : round(marginPerDelivered * (input.deliveryRate / 100));
    const note =
      contributionPerPlaced === null
        ? "ناقص رقم — شوف «اللي الأرقام دي مش قادرة تقوله»"
        : contributionPerPlaced <= 0
          ? "خسارة عند السعر ده"
          : changePercent === 0
            ? "السعر الحالي"
            : changePercent > 0
              ? "أعلى — والعملاء هيقلّوا، والرقم مش بيقدّر قد إيه"
              : "أقل — بيبيع أكتر، والرقم مش بيقدّر قد إيه";
    points.push({ price, changePercent, costPerDelivered, marginPerDelivered, contributionPerPlaced, note });
  }

  const measured = points.filter((point): point is Point & { contributionPerPlaced: number } => point.contributionPerPlaced !== null);
  const best = measured.length ? measured.reduce((highest, point) => (point.contributionPerPlaced > highest.contributionPerPlaced ? point : highest)) : null;

  return { points, best, missing, caveat: CAVEAT };
}

const CAVEAT =
  "أعلى مساهمة عند سعر مش توصية سعر. الرقم ده بيقول كل أوردر مسجّل بيسيب كام عند كل سعر لو الطلب ما اتغيّرش — والطلب بيتغيّر. لو عندك تقدير لتغيّر الطلب أو نسبة التسليم مع السعر، دخّله؛ من غيره ده مقارنة مش قرار.";

/**
 * The contribution per placed order at one price, for a single what-if the owner types.
 * Same arithmetic as the ladder, exposed on its own so a screen can answer one question.
 */
export function contributionAt(input: { price: number; cost: number; shipping: number; deliveryRate: number }): number | null {
  if (![input.price, input.cost, input.shipping, input.deliveryRate].every((value) => Number.isFinite(value))) return null;
  if (input.price <= 0 || input.deliveryRate <= 0 || input.deliveryRate > 100) return null;
  return round((input.price - input.cost - input.shipping) * (input.deliveryRate / 100));
}

/** Where the ladder says the money is, in one line — or why it cannot say. */
export function ladderLine(ladder: Ladder): string {
  if (ladder.best === null) {
    return ladder.missing.length
      ? `مش مقاس: ${ladder.missing.map((gap) => gap.what).join(" · ")}`
      : "مفيش سعر قابل للحساب.";
  }
  return `أعلى مساهمة عند ${ladder.best.price} (${ladder.best.changePercent > 0 ? "+" : ""}${ladder.best.changePercent}%) — ${ladder.best.contributionPerPlaced} لكل أوردر مسجّل.`;
}
