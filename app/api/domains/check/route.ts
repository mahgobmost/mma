// Does this domain actually serve this shop?
//
// The browser cannot answer that: a fetch to another origin is blocked by CORS, and a no-cors read is
// opaque. So the check runs here, on the server, and returns three facts: whether the domain answers at
// all, what status it answered with, and whether the page it returned is this store's own page.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../../../../lib/config";
import { publicUrl, safeFetch } from "@/lib/api/safe-fetch";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // A signed-in person, first: this route makes the server fetch a URL someone typed, and an open one is a
  // way into the network the server sits on.
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, reason: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) return NextResponse.json({ ok: false, reason: "not_authenticated", message: "الجلسة مش صالحة." }, { status: 401 });

  const url = new URL(request.url);
  const domain = (url.searchParams.get("domain") ?? "").trim().toLowerCase();
  const slug = (url.searchParams.get("slug") ?? "").trim();
  if (!domain || !domain.includes(".")) {
    return NextResponse.json({ ok: false, reason: "bad_domain" }, { status: 400 });
  }
  // A private address, a reserved name or a port that is not a website is refused before any request is
  // made — `169.254.169.254` answers with cloud credentials, and it is one query string away.
  const target = publicUrl(`https://${domain}/`);
  if (!target) {
    return NextResponse.json(
      { ok: false, reason: "not_public", message: "العنوان ده مش دومين عام — مش بنفتح عناوين الشبكة الداخلية." },
      { status: 400 },
    );
  }
  const page = await safeFetch(target.toString(), { cache: "no-store", headers: { "user-agent": "mma-domain-check" } });
  if (!page.ok) return NextResponse.json({ ok: false, reason: page.reason });
  const serves = Boolean(slug) && page.text.includes(`data-store="${slug}"`);
  return NextResponse.json({ ok: true, status: page.status, serves, finalUrl: page.finalUrl });
}
