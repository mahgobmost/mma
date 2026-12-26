// One run's score is one sample, and a sample is not a measure.
//
// The same stage, the same code and the same brain scored 40 and then 100 in two runs: the judge
// is a model, and a model's single answer carries its own noise. What the screen shows has to say
// so — a median over the last few runs, and the range beside it, so nobody reads one number as if
// it were the work's true worth.

export type Spread = {
  /** The middle score: what the number is, when there is more than one run. */
  median: number;
  /** The lowest and highest of the runs that were counted. */
  min: number;
  max: number;
  /** How many runs this came from. One run is a sample, not a spread. */
  runs: number;
};

export function median(values: number[]): number | null {
  const clean = values.filter((v) => typeof v === "number" && !Number.isNaN(v)).sort((a, b) => a - b);
  if (clean.length === 0) return null;
  const middle = Math.floor(clean.length / 2);
  if (clean.length % 2 === 1) return clean[middle]!;
  return Math.round((clean[middle - 1]! + clean[middle]!) / 2);
}

/** The median with its range, or null when there is nothing to say. */
export function spread(values: number[]): Spread | null {
  const clean = values.filter((v) => typeof v === "number" && !Number.isNaN(v));
  if (clean.length === 0) return null;
  const middle = median(clean);
  if (middle === null) return null;
  return { median: middle, min: Math.min(...clean), max: Math.max(...clean), runs: clean.length };
}

/**
 * How much a stage's score moved across the runs it was measured in. Above `limit` the score is
 * not a stable reading of the work, and the honest thing is to say so rather than show the median
 * as if it were exact.
 */
export function isUnstable(values: number[], limit = 20): boolean {
  const s = spread(values);
  if (!s || s.runs < 2) return false;
  return s.max - s.min > limit;
}
