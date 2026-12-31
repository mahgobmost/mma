// Does this domain actually serve this shop?
//
// The browser cannot answer that: a fetch to another origin is blocked by CORS, and a no-cors read is
// opaque. So the check runs here, on the server, and returns three facts: whether the domain answers at
// all, what status it answered with, and whether the page it returned is this store's own page.
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const domain = (url.searchParams.get("domain") ?? "").trim().toLowerCase();
  const slug = (url.searchParams.get("slug") ?? "").trim();
  if (!domain || !domain.includes(".")) {
    return NextResponse.json({ ok: false, reason: "bad_domain" }, { status: 400 });
  }
  try {
    const page = await fetch(`https://${domain}/`, { redirect: "follow", cache: "no-store", headers: { "user-agent": "mma-domain-check" } });
    const html = page.ok ? await page.text() : "";
    const serves = Boolean(slug) && html.includes(`data-store="${slug}"`);
    return NextResponse.json({ ok: true, status: page.status, serves });
  } catch {
    return NextResponse.json({ ok: false, reason: "unreachable" });
  }
}
