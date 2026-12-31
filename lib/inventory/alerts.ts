// Who is actually being watched.
//
// A low-stock alert is a threshold and a count, and a product with no threshold has no alert. The
// report only listed the products that had one, so a shop where nobody set a threshold showed an empty
// «قرب يخلص» list under the sentence «كل صنف فوق حد التنبيه بتاعه» — which is the one thing that was
// certainly not true: nothing was being watched. The count of unwatched products is a fact the screen
// can say out loud, so it is computed here, once, and tested without a database.

export type StockWatch = { total: number | null; threshold: number | null };

export type AlertCoverage = {
  /** Products with a threshold above zero: the ones an alert can fire for. */
  watched: number;
  /** Watched products whose count has reached their threshold. */
  belowThreshold: number;
  /** Products with no threshold: the alert is off for them, and that is a state, not a zero. */
  noThreshold: number;
};

export function alertCoverage(rows: StockWatch[]): AlertCoverage {
  let belowThreshold = 0;
  let noThreshold = 0;
  for (const row of rows) {
    const threshold = row.threshold ?? 0;
    // Zero is not «alert me at zero units»: the report's own rule is that a threshold has to be written
    // down before it can fire, and a zero is what a row without one reads as.
    if (threshold <= 0) {
      noThreshold += 1;
      continue;
    }
    if (row.total !== null && row.total <= threshold) belowThreshold += 1;
  }
  return { watched: rows.length - noThreshold, belowThreshold, noThreshold };
}
