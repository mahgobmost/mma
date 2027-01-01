// أسماء الفلوس في التقارير — مكان واحد.
//
// العطل المقيس: الداشبورد والتقرير كانوا بيسموا `sum(total)` «إيراد»/«المبيعات». على مساحة الاختبار
// ده طلع 7,078 جنيه من 11 أوردر كلهم `unpaid` — يعني رقم مش فلوس. التاجر بيبني قرار على الرقم ده.
//
// الأربعة بأسمائهم، وكل اسم بيقول نوع الرقم: قيمة طلبات، فلوس دخلت، فلوس رجعت، صافي.
export const MONEY_LABELS = {
  ordersValue: "قيمة الأوردرات",
  collected: "الفلوس اللي دخلت",
  refunded: "المرتجع",
  net: "الصافي",
} as const;

export type MoneyFigure = keyof typeof MONEY_LABELS;

/** الاسم اللي بيتكتب جنب الرقم. */
export function moneyLabel(figure: MoneyFigure): string {
  return MONEY_LABELS[figure];
}

/** الشرح اللي بيمنع قراءة الرقم غلط — «قيمة الأوردرات» مش فلوس مقبوضة. */
export function moneyNote(figure: MoneyFigure): string {
  switch (figure) {
    case "ordersValue":
      return "قيمة الطلبات — مش فلوس مقبوضة";
    case "collected":
      return "اللي اتسجّل إنه دخل فعلًا";
    case "refunded":
      return "اللي رجع للعميل";
    case "net":
      return "دخل − مرتجع";
  }
}
