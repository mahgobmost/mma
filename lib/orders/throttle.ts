// How many orders one phone or one connection may place in an hour.
//
// The in-memory limit on the order routes is per instance: a Worker's counter starts at zero on every
// new instance, and a bot that opens a new connection walks straight past it. The live check proved it —
// twelve requests on separate connections, not one refusal.
//
// The count that cannot be walked past is the one in the database. `landing_orders` already carries
// `phone`, `ip` and `created_at`, so this is one indexed read per call, no new table and no durable
// object. A cancelled order does not count: cancelling means the number is not a spammer.
const WINDOW_MS = 60 * 60 * 1000;
// Six an hour, because a household genuinely orders more than once in an evening — a second size, a
// gift for a neighbour — and a number that is refused for being a repeat customer is a lost sale. A
// flood does not look like six: it looks like thirty, and it changes numbers, which is why the network
// limit below is the one that has to hold.
export const PHONE_LIMIT = 6;
export const IP_LIMIT = 10;

type Reader = {
  from: (table: string) => {
    select: (columns: string, options: { count: "exact"; head: true }) => {
      eq: (column: string, value: string) => {
        eq: (column: string, value: string) => {
          gte: (column: string, value: string) => {
            neq: (column: string, value: string) => Promise<{ count: number | null; error: { message: string } | null }>;
          };
        };
      };
    };
  };
};

/**
 * `counted: false` means the counter could not see the orders at all.
 *
 * `publicReader()` uses the service key when it is configured and falls back to the anon key when it is
 * not — and the anon key reads zero rows from `landing_orders` without an error, because that table's
 * policy is for `authenticated`. A limit that counts zero rows forever is not a limit, it is a line of
 * code that looks like one. The verdict says which of the two happened, so the route never claims a
 * protection it does not have.
 */
export type ThrottleVerdict = { ok: true; counted: boolean } | { ok: false; message: string };

/** Whether this order may be written at all, decided from the rows already in the database. */
export async function orderThrottle(input: {
  sb: unknown;
  workspaceId: string;
  phone: string;
  ip?: string;
  now?: number;
  /** Whether the client behind `sb` can actually read `landing_orders` (the service key is set). */
  canCount?: boolean;
}): Promise<ThrottleVerdict> {
  if (input.canCount === false) return { ok: true, counted: false };
  const sb = input.sb as Reader;
  const since = new Date((input.now ?? Date.now()) - WINDOW_MS).toISOString();
  const count = async (column: "phone" | "ip", value: string) => {
    const read = await sb
      .from("landing_orders")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", input.workspaceId)
      .eq(column, value)
      .gte("created_at", since)
      .neq("status", "cancelled");
    // A read that fails is not a reason to refuse a real customer's order: the order proceeds and the
    // in-memory limit stays as the first layer.
    return read.error ? null : (read.count ?? 0);
  };

  if (input.phone) {
    const samePhone = await count("phone", input.phone);
    if (samePhone !== null && samePhone >= PHONE_LIMIT) {
      return { ok: false, message: "وصلنا أوردرات كتير من الرقم ده — جرّب بعد شوية." };
    }
  }
  if (input.ip) {
    const sameIp = await count("ip", input.ip);
    if (sameIp !== null && sameIp >= IP_LIMIT) {
      return { ok: false, message: "وصلنا أوردرات كتير من الشبكة دي — جرّب بعد شوية." };
    }
  }
  return { ok: true, counted: true };
}
