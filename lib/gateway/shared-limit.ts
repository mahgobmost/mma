// الحد المشترك: نفس قاعدة الحد المحلي، بس العدّاد في القاعدة بدل ذاكرة الـisolate.
//
// `rate-limit.ts` بيحسب القرار على حالة في الذاكرة، والـWorker بيتنسخ على نسخ كتير: كل نسخة عندها
// نافذتها، فمهاجم بـ٥٠ اتصال بياخد ٥٠ نافذة. الدالة `rate_limit_take` (0362) بتحسب نفس القرار على صف
// واحد في القاعدة، فالطلب اللي بيعدّي في نسخة بيحسب على النسخة التانية.
//
// الحد المحلي بيفضل الأول (رخيص، وبيمنع الانفجار قبل أي شبكة). المشترك بيتسأل بعديه للمسارات الحسّاسة بس:
// الأوردر، الكتالوج، باب كلمة سر المتجر، وتقارير CSP. لو القاعدة مش موجودة أو وقعت، القرار بيرجع
// «عدّي» ومعاه `degraded` — الحماية بتتراجع، بس المتجر مايقفش، والراوت بيقولها في الهيدر بدل ما يسكت.
export type SharedRule = { limit: number; windowSeconds: number };

/** المسارات اللي بتدفع تمن العدّاد المشترك (نداء قاعدة لكل طلب). مش كل راوت: التقارير مش هتستفيد. */
export const SHARED_RULES: Record<string, SharedRule> = {
  "POST /api/landing/order": { limit: 10, windowSeconds: 60 },
  "POST /api/store/order": { limit: 10, windowSeconds: 60 },
  "POST /api/store/cart-order": { limit: 10, windowSeconds: 60 },
  "POST /api/store/track": { limit: 20, windowSeconds: 60 },
  "POST /api/storefront/password": { limit: 5, windowSeconds: 60 },
  "GET /api/store/catalog": { limit: 60, windowSeconds: 60 },
  "POST /api/csp-report": { limit: 60, windowSeconds: 60 },
};

/**
 * محاولات الدخول والتسجيل.
 *
 * مش في `SHARED_RULES` عن قصد: العدّاد بيتحسب جوّه الراوت نفسه (`/api/auth/attempt`)، فلو الميدل وير
 * كمان كان بيعدّها كانت كل محاولة بتتحسب مرتين والنافذة بتقصر للنص.
 */
export const AUTH_RULE: SharedRule = { limit: 10, windowSeconds: 60 };

export function sharedRuleFor(route: string): SharedRule | null {
  return SHARED_RULES[route] ?? null;
}

/** الدلو: المسار + المتصل. نفس المتصل على مسارين = دلوان، ومتصلان على مسار = دلوان. */
export function bucketFor(route: string, caller: string): string {
  const who = String(caller ?? "").trim().slice(-64) || "anon";
  return `${route}:${who}`;
}

export type SharedDecision = {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  /** هل الحكم جه من القاعدة فعلًا، ولا من السقوط الآمن؟ */
  degraded: boolean;
};

export type TakeAnswer = { allowed: boolean; hits?: number; limit?: number; retry_after?: number };

/** الرد الخام من `rate_limit_take` بقرار مفهوم. الغياب والقيم الغريبة بتتحسب «عدّي». */
export function decisionFrom(answer: TakeAnswer | null | undefined, rule: SharedRule): SharedDecision {
  if (!answer || typeof answer.allowed !== "boolean") {
    return { allowed: true, remaining: rule.limit, retryAfterSec: 0, degraded: true };
  }
  const hits = Number(answer.hits ?? 0);
  return {
    allowed: answer.allowed,
    remaining: Math.max(0, rule.limit - hits),
    retryAfterSec: Math.max(0, Number(answer.retry_after ?? 0)),
    degraded: false,
  };
}

/**
 * القرار المشترك، مع نداء القاعدة محقون من برّه (زي `checkApiKey`): القواعد بتتختبر بلا شبكة،
 * والراوت هو اللي بيمرّر `rpc`.
 */
export async function takeShared(
  route: string,
  caller: string,
  call: (bucket: string, rule: SharedRule) => Promise<TakeAnswer | null>,
): Promise<SharedDecision | null> {
  const rule = sharedRuleFor(route);
  if (!rule) return null;
  try {
    return decisionFrom(await call(bucketFor(route, caller), rule), rule);
  } catch {
    return { allowed: true, remaining: rule.limit, retryAfterSec: 0, degraded: true };
  }
}

/**
 * محاولة دخول واحدة. نفس `takeShared` بس بدلو ثابت (`auth.attempt`) وقاعدة `AUTH_RULE`، عشان الراوت
 * يعدّ بنفسه قبل ما ينادي Supabase — ومن غير ما الميدل وير يعدّ تاني.
 */
export async function takeAuthAttempt(
  caller: string,
  call: (bucket: string, rule: SharedRule) => Promise<TakeAnswer | null>,
): Promise<SharedDecision> {
  try {
    return decisionFrom(await call(bucketFor("auth.attempt", caller), AUTH_RULE), AUTH_RULE);
  } catch {
    return { allowed: true, remaining: AUTH_RULE.limit, retryAfterSec: 0, degraded: true };
  }
}

/** الهيدرات اللي بتقول للمتصل (ولينا) أنهي حد اشتغل. */
export function sharedHeaders(decision: SharedDecision, rule: SharedRule): Record<string, string> {
  return {
    "x-ratelimit-source": decision.degraded ? "local-degraded" : "shared",
    "x-ratelimit-limit": String(rule.limit),
    "x-ratelimit-remaining": String(decision.remaining),
    // الهيدر ده بيقول العدّاد ده جاي منين وبكام: `shared` = القاعدة، `local` = عدّ محلي والجداول مش
    // متاحة. طلب التدقيق كان بيقيس وجوده على `/api/auth/attempt` وكان صفر لأن الراوت ما كانش بيبعته.
    "x-shared-limit": `${decision.degraded ? "local" : "shared"}:${decision.remaining}/${rule.limit}`,
    ...(decision.allowed ? {} : { "retry-after": String(decision.retryAfterSec) }),
  };
}

/** الرد الموحّد عند الرفض. */
export function refusalBody(route: string, decision: SharedDecision): string {
  return JSON.stringify({
    ok: false,
    code: "rate_limited",
    message: `محاولات كتير على ${route}. استنى ${decision.retryAfterSec} ثانية.`,
  });
}
