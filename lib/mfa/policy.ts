// قرارات المصادقة الثانية كدالة في الأرقام: الحالة داخلة، القرار خارج.
//
// اللي بيفضل في الراوت: قراية الحالة من القاعدة والكتابة فيها. اللي بيتقرر هنا: هل الحساب ده لازم
// مصادقة تانية؟ هل الجلسة دي عدّت؟ هل اتقفل من كتر المحاولات؟ — وكلها بتتختبر من غير شبكة.

export type MfaState = {
  /** فيه سر متأكد (التفعيل خلص). */
  enrolled: boolean;
  /** فيه سر متسجل بس لسه ماتأكدش برمز. */
  pending: boolean;
  /** الحساب ده لازم مصادقة تانية (حساب المنصة) — بيتحسب في القاعدة، وممكن يتقفل من البيئة. */
  required: boolean;
  /** الجلسة دي عدّت التحقق خلاص. */
  verified: boolean;
  lockedUntil: string | null;
  codesLeft: number;
  failedCount: number;
};

export const EMPTY_STATE: MfaState = {
  enrolled: false,
  pending: false,
  required: false,
  verified: false,
  lockedUntil: null,
  codesLeft: 0,
  failedCount: 0,
};

/** صف `mfa_state()` → حالة مفهومة. أي شكل غير متوقع = «مش متأكد»، مش «مفعّل». */
export function stateFrom(raw: unknown): MfaState {
  const row = (raw ?? {}) as Record<string, unknown>;
  const bool = (value: unknown) => value === true;
  const count = (value: unknown) => {
    const n = Number(value ?? 0);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  const locked = typeof row.locked_until === "string" && row.locked_until.trim() !== "" ? row.locked_until : null;
  return {
    enrolled: bool(row.enrolled),
    pending: bool(row.pending),
    required: bool(row.required),
    verified: bool(row.verified),
    lockedUntil: locked,
    codesLeft: count(row.codes_left),
    failedCount: count(row.failed_count),
  };
}

/** حد المحاولات على التحقق: ٦ محاولات في ٥ دقايق للحساب، و٨ فشل ورا بعض = قفل ربع ساعة. */
export const VERIFY_RULE = { limit: 6, windowSeconds: 300 };
export const MAX_FAILURES = 8;
export const LOCK_MINUTES = 15;
/** مدة الجلسة اللي عدّت التحقق: ١٢ ساعة، وبعدها الرمز يتطلب تاني. */
export const SESSION_HOURS = 12;

/** مفتاح القفل في البيئة: `MFA_ENFORCE_OWNER=off` بيوقف الإلزام من غير نشر كود. */
export function enforcementOn(env: Record<string, string | undefined> = process.env as Record<string, string | undefined>): boolean {
  return String(env.MFA_ENFORCE_OWNER ?? "").trim().toLowerCase() !== "off";
}

export type Gate = { allowed: boolean; code: string | null; message: string | null; status: number };

export function lockedMessage(until: string | null, now: number = Date.now()): string {
  const at = until ? Date.parse(until) : NaN;
  if (!Number.isFinite(at)) return "المحاولات اتقفلت مؤقتًا — استنى شوية وجرّب تاني.";
  const minutes = Math.max(1, Math.ceil((at - now) / 60000));
  return `محاولات كتير غلط — التحقق مقفول ${minutes} دقيقة كمان.`;
}

/**
 * البوابة اللي الراوتات بتسألها: هل الجلسة دي مسموح لها تكمل؟
 *
 * - حساب مش مفعّل عنده مصادقة تانية: مفيش تغيير (كل التجار زي الأول).
 * - حساب مفعّل وجلسته عدّت: يعدّي.
 * - حساب مفعّل وجلسته لسه: 403 باسم واضح، مش صفحة فاضية.
 */
export function gateFor(state: MfaState, options: { enforce?: boolean; now?: number } = {}): Gate {
  const enforce = options.enforce ?? true;
  if (enforce && state.lockedUntil) {
    const at = Date.parse(state.lockedUntil);
    if (Number.isFinite(at) && at > (options.now ?? Date.now())) {
      return { allowed: false, code: "mfa_locked", message: lockedMessage(state.lockedUntil, options.now), status: 429 };
    }
  }
  // الحساب المفروض عليه مصادقة ثانية ولسه مامفعّلهاش: البوابة بتقفل البيانات، **وبتسيب مسارات
  // التفعيل مفتوحة** (الراودات دي بتسأل `askerOf` مش `callerOf`). القفل الكامل هنا كان بيقفل صاحب
  // الحساب برّه من غير طريقة يفعّلها؛ القفل ده بيقفله عن اللوحة وعنده باب التفعيل.
  if (enforce && state.required && !state.enrolled) {
    return {
      allowed: false,
      code: "mfa_setup_required",
      message: "الحساب ده لازم مصادقة ثانية — فعّلها من صفحة التفعيل الأول، وبعدها كمّل.",
      status: 403,
    };
  }
  if (!state.enrolled) return { allowed: true, code: null, message: null, status: 200 };
  if (state.verified) return { allowed: true, code: null, message: null, status: 200 };
  return {
    allowed: false,
    code: "mfa_required",
    message: "الحساب ده محمي بمصادقة ثانية — اكتب الرمز من تطبيق المصادقة الأول.",
    status: 403,
  };
}

/**
 * البوابة مقدرتش تقرا الحالة (شبكة، خطأ في الدالة، جدول مقفول).
 *
 * «مش عارف» مش «مسموح»: الخطأ في قراية الحالة معناه إننا مانعرفش إذا كان الحساب محمي، والقرار
 * الآمن إن الطلب يقف بجملة تقول السبب — مش يعدّي على أساس إن «مفيش مصادقة تانية».
 * الاستثناء الوحيد: الدالة نفسها مش موجودة (ميجريشن لسه ما اتطبّقش) — ساعتها الميزة غايبة فعلًا،
 * والسماح هو الصح، وإلا كل حساب على قاعدة جديدة بيتقفل.
 */
export function stateUnavailableGate(): Gate {
  return {
    allowed: false,
    code: "mfa_state_unavailable",
    message: "مقدرناش نتأكد من حالة المصادقة الثانية دلوقتي — جرّب تاني بعد شوية.",
    status: 503,
  };
}

/** بعد كلمة السر: فين يروح المستخدم؟ */
export function nextScreen(state: MfaState, options: { enforce?: boolean } = {}): "dashboard" | "setup" | "challenge" {
  const enforce = options.enforce ?? true;
  if (!enforce || !state.required) return state.enrolled && !state.verified ? "challenge" : "dashboard";
  if (!state.enrolled) return "setup";
  if (!state.verified) return "challenge";
  return "dashboard";
}

/** الحالة اللي الشاشة بتعرضها بلغة واحدة. */
export function statusLine(state: MfaState): string {
  if (state.lockedUntil && Date.parse(state.lockedUntil) > Date.now()) return lockedMessage(state.lockedUntil);
  if (state.enrolled) return state.verified ? "المصادقة الثانية مفعّلة، والجلسة دي عدّت التحقق." : "المصادقة الثانية مفعّلة — محتاج رمز عشان تكمل.";
  if (state.pending) return "في تفعيل بدأ ولسه ماتأكدش برمز.";
  if (state.required) return "الحساب ده حساب منصة — المصادقة الثانية إلزامية عليه.";
  return "المصادقة الثانية مش مفعّلة على الحساب ده.";
}
