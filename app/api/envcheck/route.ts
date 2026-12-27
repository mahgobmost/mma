// Which names the request's Cloudflare context actually carries — names only, never a value.
//
// The question this answers: does `getCloudflareContext().env` contain `AI` at all in a normal API
// route? /api/ai/check reaches cloudflare_ai through the same call, so if this says the env has no AI
// key, the difference is in the route (or the import), not in the binding. If it says AI is there, then
// a route that still reports no binding is reading it wrong.
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const global = globalThis as unknown as { __env__?: Record<string, unknown> };
  const globalKeys = Object.keys(global.__env__ ?? {}).sort();
  let ctxKeys: string[] = [];
  let ctxError: string | null = null;
  let hasAiFunction = false;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const ctx = getCloudflareContext() as unknown as { env?: Record<string, unknown> } | undefined;
    const env = ctx?.env ?? {};
    ctxKeys = Object.keys(env).sort();
    const ai = (env as { AI?: { run?: unknown } }).AI;
    hasAiFunction = Boolean(ai && typeof ai.run === "function");
  } catch (error) {
    ctxError = String(error).slice(0, 200);
  }
  return NextResponse.json(
    {
      ok: true,
      hasGlobalEnv: typeof global.__env__ !== "undefined",
      globalKeys,
      ctxKeyCount: ctxKeys.length,
      ctxKeys,
      ctxHasAiWithRun: hasAiFunction,
      ctxError,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
