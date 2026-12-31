// Planning an experiment before running it: how many people it needs, and how long that takes.
//
// The spec asks for a growth experiment director. The director's first job is not picking ideas, it
// is refusing to call a result on a sample that cannot carry it. So this module answers one question
// with arithmetic: given the rate today, the smallest lift worth detecting, and the traffic available,
// how many impressions per variant and how many days.
//
// The formula is the standard two-proportion approximation for 80% power at a two-sided 95% level:
//
//     n = 16 · p(1 − p) / δ²
//
// where p is the baseline rate as a fraction and δ the absolute lift to detect. The 16 is the
// rounded (1.96 + 0.84)². It is an approximation and says so: it assumes independent visitors and one
// look at the data. A sequential peek at the numbers inflates the false positive rate, which is why
// the plan carries a `peek_rule` line instead of leaving it to habit.

export type PlanInput = {
  /** Today's conversion rate, in percent. */
  baselinePercent: number;
  /** The smallest relative lift worth detecting, in percent of the baseline (10 = a tenth better). */
  minimumLiftPercent: number;
  /** Visitors per day the experiment can actually get, across all variants. */
  dailyTraffic: number;
  /** How many variants, including the control. */
  variants?: number;
  /** True when nobody entered a traffic figure: unknown is not zero, and the message says which. */
  trafficMissing?: boolean;
};

export type Plan = {
  perVariant: number;
  total: number;
  days: number | null;
  baselineFraction: number;
  liftFraction: number;
  formula: string;
  peekRule: string;
  problems: Array<{ code: string; message: string }>;
};

const Z_SUM_SQUARED = 16;

export function planExperiment(input: PlanInput): Plan {
  const variants = Math.max(2, Math.floor(input.variants ?? 2));
  const problems: Plan["problems"] = [];
  const baseline = input.baselinePercent / 100;
  const lift = (input.baselinePercent * (input.minimumLiftPercent / 100)) / 100;

  if (!Number.isFinite(input.baselinePercent) || input.baselinePercent <= 0 || input.baselinePercent >= 100) {
    problems.push({ code: "bad_baseline", message: "المعدل الحالي لازم يكون بين 0 و100 (مش صفر ولا 100)" });
  }
  if (!Number.isFinite(input.minimumLiftPercent) || input.minimumLiftPercent <= 0) {
    problems.push({ code: "bad_lift", message: "أقل فرق يستاهل القياس لازم يكون أكبر من صفر" });
  }
  if (!Number.isFinite(input.dailyTraffic) || input.dailyTraffic < 0) {
    problems.push({ code: "bad_traffic", message: "الترافيك اليومي لازم صفر أو أكبر" });
  }

  const usable = problems.length === 0;
  const perVariant = usable ? Math.ceil((Z_SUM_SQUARED * baseline * (1 - baseline)) / (lift * lift)) : 0;
  const total = perVariant * variants;
  const days = usable && input.dailyTraffic > 0 ? Math.ceil(total / input.dailyTraffic) : null;

  if (usable && days === null) {
    problems.push(
      input.trafficMissing
        ? { code: "no_traffic_entered", message: "الترافيك اليومي مش مدخل — الخطة بتقول العدد المطلوب، ومش بتقول مدة" }
        : { code: "no_traffic", message: "الترافيك اليومي صفر — الخطة بتقول العدد المطلوب، ومش بتقول مدة" },
    );
  }
  if (usable && days !== null && days > 60) {
    problems.push({
      code: "too_long",
      message: `الخطة محتاجة ${days} يوم — أطول من 60، فالأحسن تختبر فرق أكبر أو تجيب ترافيك أكتر`,
    });
  }

  return {
    perVariant,
    total,
    days,
    baselineFraction: Math.round(baseline * 10000) / 10000,
    liftFraction: Math.round(lift * 10000) / 10000,
    formula: `n = 16 × p(1−p) / δ² = 16 × ${Math.round(baseline * 10000) / 10000} × ${Math.round((1 - baseline) * 10000) / 10000} / ${Math.round(lift * 10000) / 10000}²`,
    peekRule: "متقراش النتيجة قبل ما العدد يكتمل. كل نظرة بدري بترفع نسبة الإيجابيات الكاذبة، والرقم اللي بتاخده قرار عليه مش دليل.",
    problems,
  };
}

/** The line the screen shows above the numbers. */
export function planLine(plan: Plan): string {
  if (plan.problems.some((problem) => problem.code === "bad_baseline" || problem.code === "bad_lift")) {
    return plan.problems[0]?.message ?? "الخطة مش مكتملة.";
  }
  if (plan.days === null) return `${plan.perVariant} مشاهدة للنسخة، والترافيك اليومي مش معروف فالمدة مش محسوبة.`;
  return `${plan.perVariant} مشاهدة للنسخة · ${plan.total} إجمالًا · حوالي ${plan.days} يوم.`;
}
