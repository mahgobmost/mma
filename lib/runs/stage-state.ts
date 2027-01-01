// مسار التصحيح لازم يمرّ بحالة مسموحة.
//
// اتقاس على الحي: `invalid_stage_transition: flagged -> done` — المرحلة اتعلّمت `flagged` في محاولة،
// والتصحيح بيحاول يكتبها `done` على طول، والحارس في القاعدة (`guard_run_stage_transition`) بيسمح
// `flagged → running` بس. فالرفض بيوصل للشاشة كـ«مخرجات المرحلة ماتسجلتش» والرن يقف على مرحلة نجحت
// فعلًا. اللي مش مقبول إن الحارس يرفض انتقال إحنا اللي بنعمله.
export const NEEDS_RUNNING_FIRST: ReadonlySet<string> = new Set(["flagged", "rejected", "stale"]);

export function needsRunningFirst(current: string | null | undefined): boolean {
  return NEEDS_RUNNING_FIRST.has(String(current ?? "").trim());
}
