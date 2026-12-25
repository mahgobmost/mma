// What a Brave response status means, before anything is called a working search.
//
// The vault once held a Google key under the Brave name. A provider that treats 401 as "no
// results" would report a working search that returned nothing, and every stage downstream
// would read an empty market as a real one. So a key that is refused is named as such.

export type BraveVerdict = {
  usable: boolean;
  code: "ok" | "key_not_brave" | "rate_limited" | "upstream_error";
  message: string;
};

export function classifyBraveStatus(status: number): BraveVerdict {
  if (status >= 200 && status < 300) return { usable: true, code: "ok", message: "المفتاح اشتغل." };
  if (status === 401 || status === 403) {
    return { usable: false, code: "key_not_brave", message: `المفتاح مش مفتاح Brave — اترفض بـ${status}. متسجلش إن البحث شغال.` };
  }
  if (status === 429) return { usable: false, code: "rate_limited", message: "Brave رفض بسبب الكوتة (429) — المفتاح سليم بس مستهلك." };
  return { usable: false, code: "upstream_error", message: `Brave رجّع ${status} — مش مشكلة مفتاح بالضرورة.` };
}
