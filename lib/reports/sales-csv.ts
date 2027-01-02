// ملف المبيعات: هيدر واحد وخانات واحدة.
//
// الملف بقى ليه مسارين: واحد بيتبعت على طول (`format=csv`) وواحد بيتبني في مهمة على دفعات. أي فرق بين
// الاتنين معناه ملفين مختلفين لنفس الأوردر — وده بالظبط العيب اللي بيتكرر (حقيقتين من مصدرين). فالهيدر
// والخانات وقاعدة اليوم هنا مرة واحدة، والمسارين بيقروا منها.
import { orderStateOf, paymentStateOf } from "@/lib/orders/parity";
import { roundMoney } from "@/lib/money/round";
import { SHOP_TIMEZONE } from "@/lib/reports/window";

export const SALES_CSV_HEADER = [
  "التاريخ",
  "رقم الأوردر",
  "الاسم",
  "التليفون",
  "المحافظة",
  "الحالة",
  "الدفع",
  "قيمة الأوردر",
  "المحصّل",
  "المرتجع",
  "الصافي",
  "الشحن",
  "المصدر",
];

export type SalesCsvRow = {
  id: string;
  order_no: number | null;
  name: string | null;
  phone: string | null;
  governorate: string | null;
  status: string;
  payment_status: string | null;
  total: number | null;
  shipping: number | null;
  cod_collected?: number | null;
  collected?: number | null;
  created_at: string;
  campaign_source: string | null;
  source: string | null;
};

/**
 * يوم الأوردر بتوقيت **المتجر**، مش بتوقيت السيرفر.
 *
 * `new Date(iso).getDate()` بيرجّع يوم الجهاز اللي بيشغّل الكود؛ على Workers ده UTC، فأوردر الساعة ١١
 * بالليل بتوقيت القاهرة كان بيتحسب على اليوم اللي بعده. `en-CA` بيرجّع `YYYY-MM-DD` على طول.
 */
export function salesDayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: SHOP_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export function salesCsvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * خانات الصف بنفس ترتيب الهيدر — والترتيب هو اللي بيمنع عمود يزحف لعمود.
 *
 * @param refunded مبلغ المرتجع للأوردر، أو `null` لما مفيش صف مرتجع له.
 * @param refundsUnknown القراية **نفسها** فشلت: كل أوردر بيبقى `null` هنا، و`null` في الحالة دي معناها
 *   «مش عارفين» مش «مفيش مرتجع». الفرق بين الاتنين فلوس: الملف كان بيكتب صافي = محصّل من غير خصم أي
 *   مرتجع لما قراية المرتجعات تفشل.
 */
export function salesCsvCells(row: SalesCsvRow, refunded: number | null, refundsUnknown = false): Array<string | number | null> {
  const collected = row.collected ?? row.cod_collected ?? null;
  return [
    salesDayKey(row.created_at),
    row.order_no ?? "",
    row.name ?? "",
    row.phone ?? "",
    row.governorate ?? "",
    orderStateOf(row.status).label,
    paymentStateOf(row.payment_status).label,
    row.total ?? "",
    // المحصّل: الرقم المسجّل فعلًا، مش الإجمالي. لو مش مسجّل يفضل فاضي — مش صفر.
    collected ?? "",
    refunded ?? "",
    // الصافي = المحصّل − المرتجع. مش معروف يفضل فاضي.
    // الصافي بالقرش: ٧٧٤.٥١ − ٧١٧.١٩ في الجافاسكريبت = ٥٧.٣١٩٩٩٩٩٩٩٩٩٩٩٣٦، وكان بيكتب الرقم ده
    // بالحرف في الملف. الشاشة بتقول ٥٧.٣٢ (`netOfRefunds` بتقرّب) — والملف لازم يقول نفس الحاجة.
    collected === null || refundsUnknown ? "" : roundMoney(Number(collected) - (refunded ?? 0)),
    row.shipping ?? "",
    row.campaign_source ?? row.source ?? "",
  ];
}

export function salesCsvFileName(fromIso: string): string {
  return `sales-${salesDayKey(fromIso)}.csv`;
}
