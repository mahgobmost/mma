// اسم المتجر في الواجهة العامة مش كود المساحة.
//
// العطل: `/api/store/create` كان بياخد `workspaces.name` ويحطه `facts.brandName` — والاسم ده في حساب
// جديد بيتولد من الإيميل (`bmqa16-c3f8a1`). فزائر المتجر بيفتح صفحة الشكر ويلاقي في الهيدر
// **كود** بدل اسم المتجر، وصاحب المتجر فاكر إنه كتب اسم.
const CODE_SHAPE = /^[a-z0-9._-]+$/i;

/**
 * الاسم اللي اتولّد لوحده وقت التسجيل (من الإيميل) مش اسم متجر: من غير مسافة، حروف لاتينية وأرقام
 * ورموز بس، وفيه رقم. الاسم اللي التاجر كتبه — عربي أو إنجليزي — فيه مسافة أو مالوش رقم.
 */
export function isGeneratedWorkspaceName(name: string | null | undefined): boolean {
  const text = (name ?? "").trim();
  if (!text) return true;
  if (/\s/.test(text)) return false;
  if (!CODE_SHAPE.test(text)) return false;
  return /\d/.test(text);
}

/** الاسم اللي يتحط على المتجر وقت الإنشاء: اسم التاجر لو كتبه، وإلا فاضي (والمتجر يقول «المتجر»). */
export function storeBrandName(workspaceName: string | null | undefined): string {
  const text = (workspaceName ?? "").trim();
  if (!text || isGeneratedWorkspaceName(text)) return "";
  return text.slice(0, 60);
}
