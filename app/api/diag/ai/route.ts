// Which door the AI binding is behind, asked of the deployed worker rather than of the source.
//
// Nine routes read `globalThis.__env__.AI`; two read `getCloudflareContext().env.AI`. If the first
// global is never populated on Cloudflare, those nine never see the free Workers AI binding and every
// call falls through to the paid keys — silently, because an undefined binding looks like "no AI".
//
// This route answers with booleans only: no key, no model output, nothing a stranger can use.
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = globalThis as unknown as { __env__?: { AI?: { run?: unknown } } };
  let ctxHasAI = false;
  let ctxError: string | null = null;
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = mod.getCloudflareContext() as unknown as { env?: { AI?: { run?: unknown } } } | undefined;
    ctxHasAI = Boolean(ctx?.env?.AI && typeof ctx.env.AI.run === "function");
  } catch (error) {
    ctxError = String(error).slice(0, 160);
  }
  return NextResponse.json(
    {
      ok: true,
      hasGlobalEnv: typeof g.__env__ !== "undefined",
      globalHasAI: Boolean(g.__env__?.AI && typeof g.__env__.AI.run === "function"),
      ctxHasAI,
      ctxError,
      model: process.env.CLOUDFLARE_AI_MODEL ?? null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
