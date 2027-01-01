// كتابة الرن: بحساب الخدمة، مش بحساب المستخدم.
//
// «التشغيل وقف عند agent_8: مخرجات المرحلة ماتسجلتش — مفيش صف رجع من القاعدة» اتكرر على مساحتين.
// السبب مش الموديل: التشغيل بيحصل على السيرفر، والكتابة كانت بتحصل بتوكن المستخدم — وRLS بترفض
// الكتابة **بلا خطأ وبلا صف** لما `is_workspace_editor` تبقى غلط. النتيجة رسالة بتقول «مفيش صف» ومحدش
// يعرف ليه.
//
// الصلاحية بتتأكد عند الباب (`/api/runs` بيقرا المشروع والخطة والبراند برين بجلسة المستخدم). بعد كده
// الكتابة بتاعة السيرفر: `runs` · `run_stages` · `stage_outputs` مش بيانات المستخدم، دي سجل تنفيذ
// السيرفر نفسه — ومفيش سبب يكتبها بتوكن حد.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "../config";

/** مفتاح الخدمة. لو مش موجود، الرن مايبدأش: كتابة بتضيع في السكوت أسوأ من رن ما اشتغلش. */
export function runWriter() {
  const serviceKey = (process.env.SUPABASE_SERVICE_KEY ?? "").trim();
  if (!serviceKey) {
    throw new Error("service_key_missing: SUPABASE_SERVICE_KEY مش متضبط — سجل التشغيل بيتكتب بحساب الخدمة، ومش بينزل على توكن المستخدم في السكوت.");
  }
  return createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** رسالة الفشل: سبب القاعدة لو قاله، وإلا الجملة اللي بتقول إن الصف مارجعش. */
export function writeFailure(what: string, error: { message?: string } | null | undefined): string {
  const reason = (error?.message ?? "").trim();
  return reason ? `${what} — ${reason}` : `${what} — مفيش صف رجع من القاعدة.`;
}
