// حدود منصة Cloudflare اللي إحنا شغالين عليها، والتصنيف اللي بيحوّل «فاضل كام» لقرار.
//
// **الأرقام دي مش من الذاكرة:** مقروءة من صفحة الحدود الرسمية يوم ٢ يناير ٢٠٢٧، والرابط في `LIMITS_SOURCE`.
// لو الخطة اتغيّرت، الرقم بيتغيّر من `PLATFORM_REQUESTS_PER_DAY` في البيئة — من غير نشر كود.
//
// السبب اللي خلّى الملف ده موجود: الخطة المجانية بتقطع الـWorker عند ١٠٠ ألف طلب في اليوم وترجّع صفحة
// Cloudflare (خطأ ١٠٢٧) — يعني المتجر بيقف فجأة من غير سبب مفهوم لصاحبه ولا للعميل. الرفض هنا بيحصل
// **قبل** السقف، وبصوت عالي: ٥٠٣ وجسم عربي بيقول إيه اللي حصل، والقراءة (GET) بتفضل شغالة عشان المتجر
// يتشاف ويتصفح. الكتابة (أوردر، تسجيل، دفع) هي اللي بتترفض، لأنها اللي بتضيّع فلوس لو ضاعت في النص.

/** حدود خطة Workers Free كما هي في التوثيق الرسمي. */
export const PLATFORM_LIMITS = {
  /** طلبات في اليوم لكل حساب، بتترجع الساعة ١٢ بالليل UTC. السقف اللي بنقيس عليه. */
  requestsPerDay: 100_000,
  /** مللي ثانية CPU للطلب. مش وقت الانتظار — الشبكة مش محسوبة. */
  cpuMsPerRequest: 10,
  /** نداءات خارجية للطلب الواحد. */
  subrequestsPerRequest: 50,
  /** ميجابايت للـisolate. */
  memoryMbPerIsolate: 128,
} as const;

/** المصدر والتاريخ — أي رقم فوق بيتحاسب على السطر ده. */
export const LIMITS_SOURCE = "https://developers.cloudflare.com/workers/platform/limits/ — مقروءة 2027-01-02";

/** من هنا نبدأ نقول للناس. */
export const WARN_PCT = 90;
/** من هنا نرفض الكتابة. */
export const CAP_PCT = 98;

export type LimitState = "ok" | "warn" | "cap" | "unmeasured";

/**
 * النسبة المئوية، أو `null` لو المدخلات مش أرقام صالحة.
 *
 * `null` مش صفر: الصفر معناه «مفيش استخدام»، و`null` معناه «مش عارف» — والاتنين بيعملوا قرارين مختلفين.
 */
export function pctOf(used: number, limit: number): number | null {
  if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0 || used < 0) return null;
  return Math.round((used / limit) * 1000) / 10;
}

/** التصنيف من نسبة. `null` = غير مقيس، ومابيرفضش حاجة. */
export function classify(pct: number | null): LimitState {
  if (pct === null) return "unmeasured";
  if (pct >= CAP_PCT) return "cap";
  if (pct >= WARN_PCT) return "warn";
  return "ok";
}

/** الكتابة = أي حاجة مش قراءة. الرفض بيمس الكتابة بس. */
export function isWriteMethod(method: string): boolean {
  const m = String(method ?? "").toUpperCase();
  return m !== "GET" && m !== "HEAD" && m !== "OPTIONS";
}

/**
 * هل نرفض الطلب ده؟
 *
 * عند السقف: الكتابة بتترفض، والقراءة بتعدّي. عند «غير مقيس»: مفيش رفض — الحماية بتتراجع بدل ما
 * المتجر يقف على رقم مش عارفينه.
 */
export function shouldRefuse(state: LimitState, method: string): boolean {
  return state === "cap" && isWriteMethod(method);
}

/** جسم الرفض: بيقول إيه اللي حصل، وإمتى يرجع، وإن القراءة شغالة. */
export function refusalBody(used: number, limit: number): string {
  return JSON.stringify({
    ok: false,
    code: "platform_daily_limit",
    message:
      "المتجر وصل حد المنصة اليومي، فالكتابة (الأوردر والتسجيل) واقفة مؤقتًا. التصفح شغال عادي. " +
      "الحد بيرجع تلقائيًا الساعة ١٢ بالليل UTC.",
    used,
    limit,
    resets: "منتصف الليل UTC",
  });
}

export type LimitsConfig = {
  /** حساب Cloudflare — لازم عشان قراءة الاستخدام. */
  accountId: string;
  /** توكن بصلاحية Account Analytics: Read. */
  token: string;
  /** اسم الـWorker في التحليلات (scriptName). */
  scriptName: string;
  /** السقف اليومي؛ من البيئة لو الخطة اتغيّرت. */
  requestsPerDay: number;
  /** هل الإعداد كامل؟ */
  measured: boolean;
  /** لو مش كامل: الناقص بالاسم. */
  missing: string[];
};

/**
 * الإعداد من البيئة.
 *
 * القيم الفاضية بتتحسب ناقصة — `""` مش إعداد. والمتوقع من التوكن إنه Secret في الـWorker، مش متغير في
 * `wrangler.jsonc` (الملف ده بيتقرا في الريبو).
 */
export function limitsFromEnv(env: Record<string, string | undefined> | undefined): LimitsConfig {
  const read = (key: string): string => String(env?.[key] ?? "").trim();
  const accountId = read("CF_ACCOUNT_ID");
  const token = read("CF_API_TOKEN");
  const scriptName = read("CF_WORKER_SCRIPT_NAME") || "mma";
  const raw = read("PLATFORM_REQUESTS_PER_DAY");
  const parsed = raw ? Number(raw) : PLATFORM_LIMITS.requestsPerDay;
  const requestsPerDay = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : PLATFORM_LIMITS.requestsPerDay;
  const missing: string[] = [];
  if (!accountId) missing.push("CF_ACCOUNT_ID");
  if (!token) missing.push("CF_API_TOKEN");
  return { accountId, token, scriptName, requestsPerDay, measured: missing.length === 0, missing };
}
