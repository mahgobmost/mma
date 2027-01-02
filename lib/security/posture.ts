// The security posture: every control this build actually has, where it lives, and what it does not
// cover.
//
// A security page that lists only the controls it has is a sales page. The point of this module is
// the third column: `partial` and `missing` are first-class states, each with the reason and the fix.
// `lib/security/checks.test.ts` proves two of the enforced ones instead of asserting them in prose:
// every table enables RLS in the migration that creates it, and no source file carries a secret.
//
// Nothing here decides access. It records what decides access, so a reviewer can check the claim
// against the file named next to it.

export type ControlStatus = "enforced" | "partial" | "missing";

export type Control = {
  key: string;
  control: string;
  /** The file or migration that enforces it. `null` only when nothing does. */
  where: string | null;
  status: ControlStatus;
  note: string;
};

export const CONTROLS: Control[] = [
  {
    key: "tenant_rls",
    control: "عزل المستأجرين على مستوى الصفوف",
    where: "supabase/migrations/*.sql",
    status: "enforced",
    note: "كل جدول من الـ٥٦ بيفعّل RLS في نفس الميجريشن اللي بيعمله، وسياساته على عضوية الـworkspace أو صلاحية المنظمة. التست بيفشل لو جدول جديد نسي.",
  },
  {
    key: "caller_token",
    control: "كل مسار بيشتغل بتوكن المستخدم، مش بمفتاح خدمة",
    where: "app/api/*/route.ts",
    status: "enforced",
    note: "الاستثناء الوحيد شغلانة `export` (بتكتب في بَكِت خاص) وبتقرا `SUPABASE_SERVICE_KEY` من البيئة بالاسم، وبترفض بسبب مكتوب لو مش موجود.",
  },
  {
    key: "org_keys_hashed",
    control: "مفاتيح المنظمة متخزّنة كبصمة، مش كنص",
    where: "0049_org_settings.sql · lib/org/settings.ts",
    status: "enforced",
    note: "SHA-256 + بادئة للتعريف. المفتاح نفسه بيظهر مرة واحدة في الرد اللي عمله. **ولا راوت بيقبل المفتاح ده لسه** — مؤجّل بقرار، وهو سطح هجوم أقل مش أكتر.",
  },
  {
    key: "secrets_env",
    control: "مفيش سر في الكود",
    where: "lib/security/checks.test.ts",
    status: "enforced",
    note: "تست بيمسح ملفات الريبو على أنماط مفاتيح حقيقية (مفتاح خاص، JWT، `sk-`، مفتاح طويل عشوائي) وبيفشل لو لقى واحد.",
  },
  {
    key: "cron_auth",
    control: "الـcron محمي بسر ومقارنة ثابتة الوقت",
    where: "lib/gateway/cron-auth.ts · app/api/jobs/tick · app/api/schedules/tick",
    status: "enforced",
    note: "الـcron بيشتغل كل ٥ دقايق ومبيعدّيش غير بالسر: مقارنة ثابتة الوقت، والمسار بيرفض لو CRON_ENABLED مش on أو CRON_SECRET ناقص. الطلب بيقرا بمفتاح الخدمة لأن الـtick بيشتغل على كل المساحات.",
  },
  {
    key: "webhooks_hmac",
    control: "توقيع الـwebhooks بـHMAC-SHA256",
    where: "lib/gateway/webhooks.ts",
    status: "enforced",
    note: "السر من البيئة، والتوقيع بيتراجع قبل قبول الجسم.",
  },
  {
    key: "rate_limit",
    control: "حد لكل متصل على البوابة",
    where: "lib/gateway/rate-limit.ts · lib/gateway/guard.ts",
    status: "enforced",
    note: "المفتاح توكن مش IP: طلبات شخص مش بتاكل نافذة شخص تاني. البكتات في الذاكرة، فبتتصفّر مع إعادة تشغيل الـWorker.",
  },
  {
    key: "version_gate",
    control: "إصدار API مطلوب ومعلوم",
    where: "lib/gateway/version.ts",
    status: "enforced",
    note: "إصدار مش معروف بيرجع 400 بيسمّي الإصدارات الموجودة.",
  },
  {
    key: "audit_log",
    control: "سجل تدقيق لكل تغيير حسّاس",
    where: "audit_log · app/audit/page.tsx",
    status: "enforced",
    note: "مستخدم · وكيل · برومت · قرار · اعتماد · حذف · نسخة. الكتابة من الراوتس، والقراية للأعضاء.",
  },
  {
    key: "budget_ceiling",
    control: "سقف صرف بيمنع قبل ما الموديل يتنده",
    where: "lib/ai/spend.ts · lib/ai/provider.ts",
    status: "enforced",
    note: "البوابة في `lib/ai/spend.ts` بترجّع تصريح (`SpendPermit`) أو رفض، و`generate` في `lib/ai/provider.ts` بترفض أي نداء من غير تصريح — يعني الحماية جوه نقطة النداء نفسها، مش اتفاق بين الراوتس. مولّد اللاندنج (`app/api/landing/generate`) والتشخيص (`ai/check` · `model/probe`) بقوا بيسألوا نفس البوابة، وعدّاد اليوم بقى الرقم الحقيقي بدل `0`.",
  },
  {
    key: "orders_scope",
    control: "أوردرات اللاندنج محصورة على صاحبها",
    where: "0061_landing_orders_scope.sql · app/api/landing/order/route.ts",
    status: "enforced",
    note: "كانت ثغرة: القراية كانت لأي عضو في أي منظمة. `0060` ضافت `workspace_id`، وملّته من صفحة اللاندنج، وحصرت القراية والتحديث على عضوية الـworkspace. الصفوف اللي مالهاش صفحة بتفضل **مش ظاهرة** ومش ممسوحة، والعدادات في `landing_orders_scope_audit`.",
  },
  {
    key: "mfa",
    control: "مصادقة ثانية للمستخدمين",
    where: "lib/mfa · app/api/mfa/* · app/login/mfa · supabase/migrations/0382_user_mfa_totp.sql",
    status: "partial",
    note: "مبنية في الريبو: تفعيل TOTP بكود وصورة وسر، تحقق عند الدخول، ٨ رموز احتياطية كل واحد مرة واحدة، تعطيل بكلمة السر، وإلزام على حسابات المنصة. السر متخزن AES-256-GCM بمفتاح في بيئة الخادم مش في القاعدة، والرمز المستخدم مايتقبلش تاني (`last_used_step`)، وفيه حد محاولات وقفل. **الجزئي:** الراوتات بترفض الجلسة اللي ماعدّتش (403 mfa_required) والشاشات بتحوّل، لكن قراية الجداول مباشرة من Supabase بتوكن مسروق لسه ممنوعة بـRLS العضوية مش بالمصادقة الثانية — قفلها الكامل محتاج `aal2` على مستوى الـRLS.",
  },
  {
    key: "ip_allowlist",
    control: "قصر الدخول على نطاقات IP",
    where: null,
    status: "missing",
    note: "مش موجود. الـWorker بيقبل من أي مكان. محتاج قرار تشغيلي (Cloudflare Access) مش كود في الريبو.",
  },
  {
    key: "pen_test",
    control: "مراجعة أمنية خارجية",
    where: null,
    status: "missing",
    note: "مفيش. اللي موجود فحوصات داخلية على الريبو، مش اختبار اختراق.",
  },
];

export function controlsByStatus(status: ControlStatus): Control[] {
  return CONTROLS.filter((control) => control.status === status);
}

/** A control that claims to be enforced must name where, or the claim is prose. */
export function unbackedControls(): Control[] {
  return CONTROLS.filter((control) => control.status === "enforced" && !control.where);
}

export type PostureSummary = { enforced: number; partial: number; missing: number; total: number };

export function summary(): PostureSummary {
  return {
    enforced: controlsByStatus("enforced").length,
    partial: controlsByStatus("partial").length,
    missing: controlsByStatus("missing").length,
    total: CONTROLS.length,
  };
}
