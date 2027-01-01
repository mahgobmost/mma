// The link that opens a closed shop.
//
// The merchant turns وضع الصيانة on in her settings, and the shop closes to shoppers. This route is the
// way back in: it carries the key she was given, checks it against the key stored on the page, and sets a
// cookie for that browser. A wrong key opens nothing and says so once — the reply never says how much of
// the key was right.
import { NextResponse } from "next/server";
import { publicReader } from "@/lib/landing/public-reader";
import { readMaintenance } from "@/lib/storefront/maintenance";
import { STORE_KEY_COOKIE } from "@/lib/storefront/maintenance-cookie";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = (url.searchParams.get("slug") ?? "").trim();
  const key = (url.searchParams.get("key") ?? "").trim();
  if (!slug || !key) return NextResponse.json({ ok: false, code: "missing", message: "اللينك ناقص — محتاج اسم المتجر والمفتاح." }, { status: 400 });

  const page = await publicReader()
    .from("landing_pages")
    .select("body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (page.error) return NextResponse.json({ ok: false, code: "read_failed", message: "مقدرناش نقرا المتجر — جرّب تاني." }, { status: 500 });
  const stored = readMaintenance((page.data as { body?: { options?: unknown } } | null)?.body?.options);
  if (!stored.on) return NextResponse.redirect(new URL(`/s/${encodeURIComponent(slug)}`, url.origin));
  if (!stored.key || stored.key !== key) {
    return NextResponse.json({ ok: false, code: "bad_key", message: "المفتاح ده مش صح." }, { status: 403 });
  }

  const response = NextResponse.redirect(new URL(`/s/${encodeURIComponent(slug)}`, url.origin));
  // httpOnly: the key is the shop's, not the page's, and a script has no reason to read it.
  response.cookies.set(STORE_KEY_COOKIE, stored.key, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
    secure: url.protocol === "https:",
  });
  return response;
}
