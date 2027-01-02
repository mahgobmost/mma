// الخطأ قبل ما يتخزّن: الشكل، والتنقية، والسقوف.
//
// السجل ده بيستقبل محتوى من المتصفح ومن السيرفر، ومحتواه ممكن يكون فيه توكن في رسالة، أو رقم تليفون
// في مسار، أو إيميل. القاعدة: بنشيل كل حاجة شكلها سر قبل أي كتابة، وبنقصّ كل حقل، وبنشيل أي حرف تحكم
// عشان ما حدش يزوّر سطر لوج أو صف.
export type ErrorInput = {
  route: string;
  message: string;
  code?: string | null;
  sha?: string | null;
  workspaceId?: string | null;
  userRef?: string | null;
  context?: Record<string, unknown>;
};

export type ErrorEvent = {
  route: string;
  message: string;
  code: string | null;
  sha: string | null;
  workspace_id: string | null;
  user_ref: string | null;
  context: Record<string, string>;
};

const MAX_MESSAGE = 500;
const MAX_ROUTE = 200;
const MAX_CONTEXT_VALUE = 200;

/** أنماط الأسرار: JWT، مفتاح منظمة، هيدر تفويض، إيميل، رقم تليفون طويل. */
const SECRETS: Array<[RegExp, string]> = [
  [/eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g, "[jwt]"],
  [/bm_[A-Za-z0-9]{8,}/g, "[api-key]"],
  [/bma_[A-Za-z0-9]{8,}/g, "[api-key]"],
  [/bearer\s+[A-Za-z0-9._-]{8,}/gi, "bearer [token]"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
  [/\b(?:\+?\d[\d\s-]{8,}\d)\b/g, "[number]"],
];

function clean(value: unknown, max = MAX_MESSAGE): string {
  let text = typeof value === "string" ? value : value == null ? "" : String(value);
  for (const [pattern, replacement] of SECRETS) text = text.replace(pattern, replacement);
  return text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** الحدث الجاهز للإدراج، أو null لو مفيش حاجة تستاهل تتسجّل. */
export function errorEventFor(input: ErrorInput): ErrorEvent | null {
  const route = clean(input.route, MAX_ROUTE);
  const message = clean(input.message);
  if (!route || !message) return null;

  const context: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.context ?? {})) {
    if (Object.keys(context).length >= 10) break;
    const name = clean(key, 40);
    const text = clean(value, MAX_CONTEXT_VALUE);
    if (name && text) context[name] = text;
  }

  return {
    route,
    message,
    code: input.code ? clean(input.code, 80) : null,
    sha: input.sha ? clean(input.sha, 40) : null,
    workspace_id: input.workspaceId ?? null,
    user_ref: input.userRef ? clean(input.userRef, 40) : null,
    context,
  };
}
