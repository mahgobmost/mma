// Where the free Workers AI binding actually lives.
//
// Nine routes read `globalThis.__env__.AI`. On Cloudflare that global is never populated — measured on
// the deployed worker: /api/landing/generate offered only openai_compatible and groq, while
// /api/ai/check (which reads the context) reached cloudflare_ai and got a real answer from it. So the
// free binding was never reached from those routes and every call fell through to the paid keys.
//
// The binding is on the request's Cloudflare context. This is the one place that says so, so the next
// route does not have to rediscover it. It never throws: no binding is an answer, not a crash.
import type { CloudflareAiBinding } from "./provider";

type Ctx = { env?: { AI?: CloudflareAiBinding } };

export async function aiBinding(): Promise<CloudflareAiBinding | null> {
  const global = globalThis as unknown as { __env__?: { AI?: CloudflareAiBinding } };
  const fromGlobal = global.__env__?.AI;
  if (fromGlobal && typeof fromGlobal.run === "function") return fromGlobal;
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = mod.getCloudflareContext() as unknown as Ctx | undefined;
    const ai = ctx?.env?.AI;
    return ai && typeof ai.run === "function" ? ai : null;
  } catch {
    // Not running on Cloudflare (a local dev server, a test): there is no binding to find.
    return null;
  }
}
