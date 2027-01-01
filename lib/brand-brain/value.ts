// قيمة حقل في البرين كنص.
//
// كانت `typeof v === "string" ? v : v === null ? "" : JSON.stringify(v)` — و`JSON.stringify(undefined)`
// بيرجّع **undefined**، مش نص. فأي حقل **مش موجود خالص** في البرين (`findField(...)` بترجّع `undefined`)
// كان بيوقع البناء كله بـ`Cannot read properties of undefined (reading 'trim')` — 500 بجسم فاضي على أي
// برين ناقص، وده حال أغلب المشاريع الجديدة.
export function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    const json = JSON.stringify(value);
    return typeof json === "string" ? json : "";
  } catch {
    return "";
  }
}
