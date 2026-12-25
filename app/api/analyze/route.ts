// POST /api/analyze — one URL in, the page's own facts and findings out.
//
// The fetch happens here, on the server, with a hard ceiling on time and size: a page that never
// finishes loading is an error, not a hung request, and a page that is not a web page is refused.
// No model is called. What the deterministic pass cannot judge (copy, tone, competitors) is named
// in `needsModel` so the answer never looks more complete than it is.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { auditSite, parseHtml } from "../../../lib/analyze/site";

export const dynamic = "force-dynamic";

const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 12_000;

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const user = await sb.auth.getUser();
  if (user.error || !user.data.user) return fail(401, "not_authenticated", "الجلسة مش صالحة.");

  let body: { url?: string };
  try {
    body = (await request.json()) as { url?: string };
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }

  const raw = String(body.url ?? "").trim();
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return fail(400, "bad_url", "اللينك مش صالح — اكتبه كامل يبدأ بـhttps.");
  }
  if (!/^https?:$/.test(target.protocol)) return fail(400, "bad_url", "المسموح http أو https بس.");
  // A private address is not a page to analyse; it is the inside of the network.
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(target.hostname) || target.hostname.endsWith(".local")) {
    return fail(400, "private_host", "اللينك ده عنوان داخلي، مش موقع على الإنترنت.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let html = "";
  let status = 0;
  try {
    const res = await fetch(target.toString(), {
      signal: controller.signal,
      redirect: "follow",
      headers: { "user-agent": "BrandmindAnalyzer/1.0 (+site audit)", accept: "text/html,application/xhtml+xml" },
    });
    status = res.status;
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml/i.test(type)) {
      return fail(415, "not_html", `اللينك رجّع ${type || "نوع مش معروف"} مش صفحة HTML.`);
    }
    const reader = res.body?.getReader();
    if (!reader) return fail(502, "empty_body", "الصفحة رجعت فاضية.");
    let received = 0;
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      received += value.byteLength;
      if (received > MAX_BYTES) { controller.abort(); return fail(413, "too_large", "الصفحة أكبر من ٢ ميجا — مش هتتقري كاملة."); }
      chunks.push(value);
    }
    html = new TextDecoder("utf-8").decode(Buffer.concat(chunks.map((c) => Buffer.from(c))));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(502, "fetch_failed", `مقدرتش أفتح الصفحة: ${message.slice(0, 200)}`);
  } finally {
    clearTimeout(timer);
  }

  if (status >= 400) return fail(502, "fetch_failed", `الصفحة رجّعت ${status} — مفيش حاجة تتحلل.`);

  const audit = auditSite(parseHtml(html, target.toString()));
  return NextResponse.json({ ok: true, httpStatus: status, bytes: html.length, ...audit });
}
