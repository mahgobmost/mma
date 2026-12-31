// One model call, returned as the provider answered it.
//
// The point is to see the truth: which provider answered, how long it took, and the first line of
// what it said. A refused key is reported with its status, never softened into "no answer".
import { NextResponse } from "next/server";
import { createProvider, NoModelKeyError } from "../../../../lib/ai/provider";
import { isQuotaError } from "../../../../lib/ai/limits";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  }
  let body: { prompt?: string; maxTokens?: number; only?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }

  // `only: "groq"` proves the fallback provider on its own, without the primary answering first.
  const env = body.only === "groq" ? { ...process.env, AI_API_KEY: "" } : process.env;
  const provider = createProvider(env);
  const started = Date.now();
  try {
    const result = await provider.generate({
      system: "جاوب في سطر واحد بالعامية المصرية.",
      prompt: String(body.prompt ?? "قول تمام بس"),
      maxTokens: Math.max(16, Math.min(200, Number(body.maxTokens ?? 40))),
    });
    return NextResponse.json({
      ok: Boolean(result.text.trim()),
      provider: result.provider,
      chain: provider.key,
      ms: Date.now() - started,
      tokens_in: result.tokensIn,
      tokens_out: result.tokensOut,
      text: result.text.slice(0, 400),
      keys_present: {
        ai: Boolean((process.env.AI_API_KEY ?? "").trim()),
        groq: Boolean((process.env.GROQ_API_KEY ?? "").trim()),
        anthropic: Boolean((process.env.ANTHROPIC_API_KEY ?? "").trim()),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 409 });
    if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_or_exhausted", provider: provider.key, ms: Date.now() - started, message: message.slice(0, 400) }, { status: 409 });
    return NextResponse.json({ ok: false, code: "model_error", provider: provider.key, ms: Date.now() - started, message: message.slice(0, 400) }, { status: 502 });
  }
}
