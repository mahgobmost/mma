// الرقم اللي على اللوحة بيتغيّر لما الأوردر يتغيّر، مش لما أوردر جديد بس يوصل.
//
// العطل اللي الملف ده اتكتب عشانه: اللوحة كانت بتسأل كل ٣٠ ثانية عن **آخر أوردر** وبتقارن `id` بس.
// فتعديل كمية (٤١٤ → ٧٦٣) وتسجيل تحصيل (مع المندوب → صفر) مابيغيّروش الـ`id`، واللوحة بتفضل تقول
// الرقم القديم — رقم فلوس على شاشة التاجر، ثابت، وشكله حالي. البصمة دي بتشمل كل رقم بيظهر على اللوحة.
export type BoardRow = {
  id: string;
  status?: string | null;
  payment_status?: string | null;
  total?: number | null;
  cod_collected?: number | null;
};

/** بصمة الأرقام المعروضة: تتغيّر مع أي تعديل على أي أوردر، ومع وصول أوردر جديد. */
export function boardSignature(rows: BoardRow[]): string {
  return rows
    .map((row) => [row.id, row.status ?? "", row.payment_status ?? "", row.total ?? "", row.cod_collected ?? ""].join("~"))
    .join("|");
}
