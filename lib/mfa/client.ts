// النداءات اللي الشاشات بتعملها — مكان واحد، عشان الشاشة ماتعرفش تفاصيل المسارات ولا شكل الرد.

export type MfaAnswer = {
  ok: boolean;
  status: number;
  code: string | null;
  message: string | null;
  data: Record<string, unknown>;
};

export type StatusAnswer = {
  ok: boolean;
  enrolled: boolean;
  pending: boolean;
  required: boolean;
  verified: boolean;
  codesLeft: number;
  lockedUntil: string | null;
  message: string;
  next: "dashboard" | "setup" | "challenge";
};

const FALLBACK = "مقدرناش نوصل للخادم — اتأكد من النت وجرّب تاني.";

async function call(path: string, token: string, body: unknown): Promise<MfaAnswer> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body ?? {}),
    });
    const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const message = typeof payload?.message === "string" ? payload.message : null;
    const code = typeof payload?.code === "string" ? payload.code : null;
    return {
      ok: response.ok && payload?.ok !== false,
      status: response.status,
      code,
      message: response.ok ? message : message ?? FALLBACK,
      data: payload ?? {},
    };
  } catch {
    // الشبكة قطعت قبل ما يبقى فيه رد: ده مش «رفض»، ده «مش عارف» — والرسالة بتقولها.
    return { ok: false, status: 0, code: "network", message: FALLBACK, data: {} };
  }
}

export async function mfaStatus(token: string): Promise<StatusAnswer | null> {
  const answer = await call("/api/mfa/status/", token, {});
  if (!answer.ok) return null;
  const next = answer.data.next;
  return {
    ok: true,
    enrolled: answer.data.enrolled === true,
    pending: answer.data.pending === true,
    required: answer.data.required === true,
    verified: answer.data.verified === true,
    codesLeft: Number(answer.data.codes_left ?? 0),
    lockedUntil: typeof answer.data.locked_until === "string" ? answer.data.locked_until : null,
    message: typeof answer.data.message === "string" ? answer.data.message : "",
    next: next === "setup" || next === "challenge" ? next : "dashboard",
  };
}

export const mfaEnroll = (token: string, password: string) => call("/api/mfa/enroll/", token, { password });
export const mfaConfirm = (token: string, code: string) => call("/api/mfa/confirm/", token, { code });
export const mfaVerifyCode = (token: string, code: string) => call("/api/mfa/verify/", token, { code });
export const mfaVerifyBackup = (token: string, backupCode: string) => call("/api/mfa/verify/", token, { backup_code: backupCode });
export const mfaDisable = (token: string, password: string) => call("/api/mfa/disable/", token, { password });
export const mfaNewCodes = (token: string, password: string) => call("/api/mfa/backup-codes/", token, { password });

/** الرموز الاحتياطية الجاية من الخادم — شكلها مش مضمون، فبنتأكد منه قبل ما نعرضه. */
export function codesFrom(answer: MfaAnswer): string[] {
  const raw = answer.data.codes;
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item ?? "")).filter((item) => item !== "");
}
