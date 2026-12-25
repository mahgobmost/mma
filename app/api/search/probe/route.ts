// One search call, returned as the provider answered it.
//
// The point is to see the raw truth: the HTTP status, how many results came back, and the first
// two titles and URLs. A refused key is reported with its status, never softened into "no results".
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) {
    return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });
  }
  let body: { query?: string; count?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const query = String(body.query ?? "").trim() || "ساعة ذكية مصر";
  const count = Math.max(1, Math.min(10, Number(body.count ?? 3)));

  const key = (process.env.BRAVE_API_KEY ?? "").trim();
  if (!key) return NextResponse.json({ ok: false, code: "no_brave_key", message: "BRAVE_API_KEY مش متظبط على الـWorker." }, { status: 409 });

  const started = Date.now();
  const res = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${count}`, {
    headers: { Accept: "application/json", "X-Subscription-Token": key },
  });
  const text = await res.text();
  type BraveBody = { web?: { results?: Array<{ title?: string; url?: string; description?: string }> } };
  let parsed: BraveBody = {};
  try {
    parsed = JSON.parse(text) as BraveBody;
  } catch {
    parsed = {};
  }
  const results = parsed.web?.results ?? [];

  return NextResponse.json({
    ok: res.ok,
    status: res.status,
    ms: Date.now() - started,
    key_length: key.length,
    key_prefix: key.slice(0, 3),
    query,
    count: results.length,
    first_two: results.slice(0, 2).map((r) => ({ title: r.title ?? "", url: r.url ?? "" })),
    raw_head: text.slice(0, 400),
  }, { status: res.ok ? 200 : 502 });
}
