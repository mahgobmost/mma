// One search call, returned as the provider answered it.
//
// The point is to see the raw truth: which provider answered, whether it was the keyless
// fallback, how many results came back, and the first two. A refused key and a blocked page are
// reported as themselves, never softened into "no results".
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../../../../lib/config";
import { searchWeb } from "../../../../lib/analyze/search";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  }
  // A header that merely starts with «Bearer » is not a session: this route spends a model call (and a
  // search call) per press, so the token has to belong to a real signed-in person before anything runs.
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "الجلسة مش صالحة." }, { status: 401 });
  }
  let body: { query?: string; count?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const query = String(body.query ?? "").trim() || "ساعة ذكية مصر";
  const count = Math.max(1, Math.min(10, Number(body.count ?? 3)));

  const started = Date.now();
  const outcome = await searchWeb(query, { limit: count });

  return NextResponse.json({
    ok: outcome.results.length > 0,
    provider: outcome.provider,
    fallback: outcome.fallback ?? false,
    tried: outcome.tried ?? [],
    ms: Date.now() - started,
    query,
    count: outcome.results.length,
    first_two: outcome.results.slice(0, 2),
    error: outcome.error ?? null,
    brave_key_present: Boolean((process.env.BRAVE_API_KEY ?? "").trim()),
  }, { status: outcome.results.length ? 200 : 502 });
}
