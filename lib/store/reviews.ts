// Reviews, as the page reads them: a count, an average, and the rows behind both.
//
// Nothing here invents a number. An average is computed from the published rows that exist; with no
// rows there is no average at all, and the page says «لسه مفيش تقييمات» instead of «0 من 5», which
// would read as «everyone hated it». The same rule the COD screen follows for a missing measurement.

export type ReviewRow = {
  id: string;
  rating: number;
  body: string | null;
  customer_name: string;
  created_at: string;
};

export type ReviewSummary = {
  count: number;
  /** Null when nothing has been rated yet — not zero. */
  average: number | null;
  /** How many rows each star count has, 5 down to 1. */
  stars: Array<{ rating: number; count: number }>;
};

export function reviewSummary(rows: ReviewRow[]): ReviewSummary {
  const rated = rows.filter((row) => Number.isFinite(row.rating) && row.rating >= 1 && row.rating <= 5);
  const count = rated.length;
  const stars = [5, 4, 3, 2, 1].map((rating) => ({ rating, count: rated.filter((row) => Math.round(row.rating) === rating).length }));
  if (count === 0) return { count: 0, average: null, stars };
  const total = rated.reduce((sum, row) => sum + row.rating, 0);
  // One decimal: «4.3» is a rating, «4.285714» is a spreadsheet.
  return { count, average: Math.round((total / count) * 10) / 10, stars };
}

/** The name a review is signed with: the first word, and the initial of the second if there is one. */
export function reviewName(raw: string): string {
  const parts = raw.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "عميل";
  const first = parts[0] ?? "عميل";
  const second = parts[1]?.charAt(0);
  return second ? `${first} ${second}.` : first;
}

/** What a review needs to be accepted. Kept here so the route and the form agree on one rule. */
export function reviewProblems(input: { rating: number; body: string; orderNo: string; phone: string }): string[] {
  const problems: string[] = [];
  if (!Number.isFinite(input.rating) || input.rating < 1 || input.rating > 5) problems.push("اختار تقييم من 1 لـ5 نجوم.");
  if (input.body.trim().length > 1200) problems.push("التقييم طويل — 1200 حرف بحد أقصى.");
  if (!input.orderNo.trim()) problems.push("رقم الأوردر مطلوب عشان نتأكد إنك اشتريت.");
  if (!/^0?1[0-9]{9}$/.test(input.phone.replace(/\s|-/g, ""))) problems.push("رقم الموبايل اللي طلبت بيه مطلوب.");
  return problems;
}

export function reviewDateLine(iso: string): string {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return "";
  return when.toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
}
