// One line a write route adds so the gateway's limit is actually applied.
//
// `lib/gateway/guard.ts` has held the limit since it was written — the buckets, the 429 body and the
// headers that say when to come back — and no route ever called it. A limit nobody applies is a
// promise in a file. This is the call: the route names itself, the caller is the token (never the IP
// alone, so one person's burst cannot spend another person's window), and an anonymous caller falls
// back to the address the edge reports.
//
// It is a per-instance limit: the buckets live in the isolate's memory, which is what a stateless
// Worker can offer without a shared store. It stops a runaway screen and a script that hammers one
// route; it does not stop a distributed flood, and nothing here claims it does.
import { guard } from "./guard";

function callerKey(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (token) return token;
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "";
  return `ip:${ip.split(",")[0]?.trim() ?? ""}`;
}

/** The refusal response, or null when the caller is inside the limit and the route may go on. */
export function rateLimit(request: Request, route: string): Response | null {
  const decision = guard(request, route, callerKey(request));
  return decision.ok ? null : decision.response;
}
