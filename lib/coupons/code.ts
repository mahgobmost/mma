// The shape of a coupon code, and how a typed code is matched against a stored one.
//
// Two things this fixes:
//   * the screen accepted only letters, digits and a dash. Merchants write codes with an underscore
//     (`EID_10`, `SAVE_20`), and a box that refuses them refuses a real code for no reason.
//   * matching used `ilike` on the raw input. `ilike` reads `_` and `%` as wildcards, so once a code
//     could contain `_`, `SAVE_10` also matched `SAVE-10` and `SAVE 10` — a customer typing a code they
//     were never given got someone else's discount. Case still does not matter: `SUMMER` and `summer`
//     are the same coupon, and the codes already stored in lowercase keep working.
export type CodeCheck = { ok: true; code: string } | { ok: false; message: string };

const ALLOWED = /^[A-Z0-9_-]+$/;

/** Trimmed, upper-cased, and checked. This is what gets stored. */
export function couponCode(raw: string): CodeCheck {
  // Spaces around a code are the person's, not part of it; case never changes which code it is.
  const code = raw.trim().toUpperCase();
  if (!code) return { ok: false, message: "اكتبي الكود الأول." };
  if (code.length > 64) return { ok: false, message: "الكود طويل أوي — خليه ٦٤ حرف أو أقل." };
  if (!ALLOWED.test(code)) {
    return { ok: false, message: "الكود بحروف إنجليزي كبيرة وأرقام وشرطة (-) أو شرطة سفلية (_) بس (زي SAVE10 أو EID_20) — من غير مسافات ولا عربي ولا إيموجي." };
  }
  return { ok: true, code };
}

/**
 * The exact spellings a typed code is matched against — no pattern, no wildcards.
 *
 * The lookup used to be `ilike` with the pattern characters escaped, and the escape list missed `*`:
 * PostgREST reads `*` as `%` as well, so a customer typing `*` matched **every coupon in the shop** and
 * took whichever discount came back first. A longer escape list is not the fix — a wildcard that can
 * reach the database at all is the bug. The database's own identity for a code is `upper(code)`
 * (`coupons_workspace_code_idx`), so the match is exact equality on the spellings that can be stored:
 * the upper-cased code the screen writes now, and the lower-case one older codes may carry.
 */
export function couponCodeSpellings(input: string): string[] {
  const code = input.trim();
  if (!code) return [];
  const upper = code.toUpperCase();
  return [...new Set([upper, upper.toLowerCase()])];
}
