// وضع الصيانة: المتجر مقفول للزوار، وصاحبه لسه بيدخل.
//
// Shopify calls this the password page: the shop is closed to shoppers, and the way in is a word the
// owner shares — not a session. That is the shape here too, because the storefront has no server-side
// session to ask: the app keeps its login in the browser, and a page rendered at the edge cannot see it.
// So the owner gets a link with a key in it, the link sets a cookie, and the cookie opens the shop on
// that browser until the key changes.
//
// Two rules this keeps:
//   * the default is off — a flag that is absent is a shop that is open, so this file cannot close a shop
//     by being deployed;
//   * a key that does not match opens nothing, and the comparison does not answer «how much of the key
//     was right».
export type Maintenance = { on?: boolean; key?: string | null; message?: string | null };

export type MaintenanceState = "off" | "closed" | "bypass";

export function readMaintenance(options: unknown): Maintenance {
  const raw = (options as { maintenance?: Maintenance } | null | undefined)?.maintenance;
  return {
    on: raw?.on === true,
    key: typeof raw?.key === "string" && raw.key.trim() ? raw.key.trim() : null,
    message: typeof raw?.message === "string" && raw.message.trim() ? raw.message.trim() : null,
  };
}

/** Whether this request sees the shop. `cookie` is what the preview link set on that browser. */
export function maintenanceState(options: unknown, cookie: string | null): MaintenanceState {
  const maintenance = readMaintenance(options);
  if (!maintenance.on) return "off";
  // No key saved means no way in: the shop stays closed rather than opening to anyone who guesses a URL.
  if (!maintenance.key) return "closed";
  return cookie && cookie === maintenance.key ? "bypass" : "closed";
}

/** A key a merchant can paste in a link: long enough to not be guessed, short enough to read out. */
export function maintenanceKey(random: () => number = Math.random): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  let key = "";
  for (let index = 0; index < 20; index += 1) {
    key += alphabet[Math.floor(random() * alphabet.length)] ?? "a";
  }
  return key;
}

export const MAINTENANCE_TITLE = "المتجر مقفول شوية";
export const MAINTENANCE_BODY = "بنجهّز حاجة في المتجر وبنرجع حالًا. لو محتاج تكلمنا، الأرقام اللي تحت شغالة.";
