// The landing page as a real page: a public URL that returns the stored HTML itself, so a customer
// who clicks an ad lands on a page, not on a preview box inside the app.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isConfigured) return new Response("not configured", { status: 500 });
  const { id } = await context.params;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const read = await sb.from("landing_pages").select("body").eq("id", id).maybeSingle();
  if (read.error) return new Response(`read failed: ${read.error.message}`, { status: 500 });
  const body = (read.data as { body?: { html?: string } } | null)?.body;
  const html = body?.html;
  if (!html) return new Response("not found", { status: 404 });
  // The id goes into the page twice: the assignment the page reads, and the quoted placeholder the
  // product generator leaves behind. Replacing the bare token would corrupt the identifier itself.
  let page = html;
  if (!page.includes("window.__LANDING_ID__ =")) page = page.replace("<script>", `<script>window.__LANDING_ID__ = "__LANDING_ID__";</script><script>`);
  page = page.split('"__LANDING_ID__"').join(JSON.stringify(id));
  return new Response(page, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" },
  });
}
