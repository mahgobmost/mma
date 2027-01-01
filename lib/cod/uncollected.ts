// «فلوس لسه ماتحصّلتش» — الأرقام بتتقرا من الفيو `v_store_uncollected`، مش بتتحسب هنا.
//
// الفيو (`0324`) بيحسب المستحق كده: `greatest(total - collected - refunded, 0)`، وبيستثني الأوردر اللي
// بضاعته رجعت (مرتجع `received`) لأنه مش دَين. لو الشاشة حسبت بنفسها، الرقمين هيختلفوا بعد أول تعديل
// في الفيو — وهي نفس عيلة «قارئين لحقيقة واحدة».
export type UncollectedRow = {
  order_id: string;
  order_no: number | null;
  customer_name: string | null;
  phone: string | null;
  governorate: string | null;
  total: number | null;
  collected: number | null;
  refunded: number | null;
  owed: number | null;
  days_since_delivery: number | null;
};

export const UNCOLLECTED_VIEW = "v_store_uncollected";

/** المستحق بيتقرا زي ما الفيو رجّعه. مفيش طرح هنا. */
export function owedOf(row: Pick<UncollectedRow, "owed">): number | null {
  return typeof row.owed === "number" ? row.owed : null;
}

/** إجمالي المستحق على الصفوف اللي الفيو رجّعها — والمجهول مابيتحسبش صفر. */
export function owedTotal(rows: UncollectedRow[]): { total: number; unknown: number } {
  let total = 0;
  let unknown = 0;
  for (const row of rows) {
    const owed = owedOf(row);
    if (owed === null) unknown += 1;
    else total += owed;
  }
  return { total: Math.round(total * 100) / 100, unknown };
}

/** «بقاله 12 يوم» — عمر الدين جزء من القرار، مش تفصيلة. */
export function ageLine(days: number | null | undefined): string {
  if (typeof days !== "number" || !Number.isFinite(days)) return "من غير تاريخ تسليم";
  if (days <= 0) return "اتسلّم النهاردة";
  if (days === 1) return "بقاله يوم";
  if (days === 2) return "بقاله يومين";
  if (days <= 10) return `بقاله ${days} أيام`;
  return `بقاله ${days} يوم`;
}
