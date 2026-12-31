// What a domain is, decided before it is stored.
//
// The bug this exists for: the box took `https://x.com/path` and quietly saved `x.com` — a different
// string from the one she typed, with no word about it. Silent rewriting is the worst kind of help: she
// has no way to know whether the thing she asked for is the thing that got stored, and a URL with a path
// usually means she pasted the shop's page, not the domain she owns.
export type DomainCheck =
  | { ok: true; domain: string }
  | { ok: false; code: "empty" | "url" | "not_domain"; message: string };

const LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

/** The host inside a pasted link, so the refusal can name what she probably meant. */
function hostOf(raw: string): string {
  const withoutScheme = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  const host = withoutScheme.split("/")[0]?.split("?")[0]?.split("#")[0] ?? "";
  return host.split("@").pop()?.split(":")[0]?.toLowerCase() ?? "";
}

export function checkDomain(raw: string): DomainCheck {
  // Spaces around a domain are the person's, and case never changes which domain it is.
  const value = raw.trim().toLowerCase();
  if (!value) return { ok: false, code: "empty", message: "اكتبي الدومين الأول، زي shop.example.com." };

  // A link is not a domain. Saying so beats storing a different string than the one she typed.
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value) || /[/?#]/.test(value) || value.includes(":")) {
    const host = hostOf(value);
    return {
      ok: false,
      code: "url",
      message: host
        ? `ده لينك مش دومين — لو المقصود ${host} اكتبيه لوحده كده: ${host}`
        : "ده لينك مش دومين — اكتبي الدومين بس، من غير https:// ومن غير أي مسار.",
    };
  }

  if (!/^[\x20-\x7e]+$/.test(value)) {
    return { ok: false, code: "not_domain", message: "الدومين بيتكتب بالحروف اللاتينية — لو عربي، اكتبيه بصيغة xn--." };
  }

  const labels = value.split(".");
  if (labels.length < 2 || value.length > 253) {
    return { ok: false, code: "not_domain", message: "اكتبي دومين صحيح، زي shop.example.com." };
  }
  for (const label of labels) {
    if (label.length === 0 || label.length > 63 || !LABEL.test(label)) {
      return { ok: false, code: "not_domain", message: `«${value}» مش دومين صحيح — كل جزء حروف وأرقام وشرطات، ومش بيبدأ أو ينتهي بشرطة.` };
    }
  }
  // A domain needs a real ending: `shop.123` is not something a browser resolves.
  const tld = labels[labels.length - 1] ?? "";
  if (!/^[a-z]{2,}$/.test(tld)) {
    return { ok: false, code: "not_domain", message: `«${value}» آخره «${tld}» — ده مش امتداد دومين. اكتبي زي shop.example.com.` };
  }
  return { ok: true, domain: value };
}
