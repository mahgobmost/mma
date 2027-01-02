// The key in the header: what it is checked against, and what a caller gets when it is wrong.
//
// The screen at `/org` has been minting keys since 0049 and nothing ever read one: the table held a
// hash nobody compared, `last_used_at` was never written, and a revoked key was indistinguishable from
// a live one. That is worse than a missing feature — a merchant who made a key believed she had an
// integration. This is the read side.
//
// What is stored is a SHA-256 of the key (`lib/org/settings.ts`); the key itself exists only in the
// response that created it. The lookup is one function in the database (`verify_api_key`, 0330) that
// answers the whole question at once — live key? which organization? is this workspace inside it? — and
// stamps `last_used_at` on the first successful use. It has to be a function rather than a table read:
// the caller has no session, and the table is closed to `anon` on purpose.
//
// The key never reaches a log. The only thing this module will ever print is the prefix, which the
// screen already shows.
import { keyPrefix } from "@/lib/org/settings";

export const KEY_HEADER = "x-api-key";

/** What the database answers for a key: the row that matched, and the organization it belongs to. */
export type KeyRow = { key_id: string; organization_id: string };

export type KeyVerdict =
  | { kind: "none" }
  | { kind: "ok"; keyId: string; organizationId: string; prefix: string; hash: string }
  | { kind: "rejected"; status: 401 | 403 | 503; code: string; message: string };

/** A key is `bm_` and then letters: anything else is not worth a round trip to the database. */
export function looksLikeKey(value: string): boolean {
  return /^bm_[A-Za-z0-9]{8,}$/.test(value.trim());
}

export function readKeyHeader(request: Request): string {
  return (request.headers.get(KEY_HEADER) ?? "").trim();
}

/**
 * The decision, with the database call handed in: the caller passes `verify(hash, workspace)`, which
 * resolves to the matching row or null. Keeping the I/O out means the rules are tested without a
 * network, and the route layer keeps one shape whether the answer comes from the database or a test.
 */
export async function checkApiKey(
  request: Request,
  verify: (hash: string, workspaceId: string | null) => Promise<KeyRow | null>,
): Promise<KeyVerdict> {
  const raw = readKeyHeader(request);
  if (!raw) return { kind: "none" };
  if (!looksLikeKey(raw)) {
    return {
      kind: "rejected",
      status: 401,
      code: "invalid_api_key",
      message: "المفتاح اللي في الهيدر مش مفتاح من مفاتيح المنظمة. خد المفتاح من «المنظمة» ← «مفاتيح الوصول».",
    };
  }

  const { hashKey } = await import("@/lib/org/settings");
  const hash = await hashKey(raw);
  // The workspace the request claims, when it names one: a key from one organization may not read
  // another organization's data, and the function refuses the pair rather than answering the row.
  const claimed = (request.headers.get("x-workspace-id") ?? "").trim();
  let row: KeyRow | null = null;
  try {
    row = await verify(hash, claimed || null);
  } catch {
    // The lookup itself failing is not the caller's key being wrong: a 401 here would send a merchant
    // to re-mint a key that was never the problem.
    return {
      kind: "rejected",
      status: 503,
      code: "api_key_check_unavailable",
      message: "التحقق من المفتاح مش شغال دلوقتي — جرّب بعد شوية. المفتاح نفسه مش هو المشكلة.",
    };
  }

  if (!row) {
    return {
      kind: "rejected",
      status: 401,
      code: "api_key_rejected",
      message: "المفتاح ده مش صالح: يا إما ملغي، يا إما مش تابع للمساحة اللي الطلب بيطلبها. راجع «مفاتيح الوصول».",
    };
  }

  // الهاش بيكمّل مع الطلب: الراوت اللي بيقرا (`/api/v1/*`) بيثبت المفتاح تاني في القاعدة بنفس الهاش،
  // والهاش عمره ما بيطلع في رد ولا في لوج.
  return { kind: "ok", keyId: row.key_id, organizationId: row.organization_id, prefix: keyPrefix(raw), hash };
}

/**
 * What a caller sees when the key was refused. One shape, so every route answers the same way, and the
 * body never repeats the key.
 */
export function rejectionResponse(verdict: Extract<KeyVerdict, { kind: "rejected" }>): Response {
  return new Response(JSON.stringify({ ok: false, code: verdict.code, message: verdict.message }), {
    status: verdict.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** The database's own answer, through the anon key: the function is the one granted to it. */
export async function verifyWithDatabase(hash: string, workspaceId: string | null): Promise<KeyRow | null> {
  const { createClient } = await import("@supabase/supabase-js");
  const { SUPABASE_ANON_KEY, SUPABASE_URL } = await import("@/lib/config");
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("verify_api_key", { p_hash: hash, p_workspace: workspaceId });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as { key_id?: string; organization_id?: string } | null;
  if (!row?.key_id || !row.organization_id) return null;
  return { key_id: row.key_id, organization_id: row.organization_id };
}
