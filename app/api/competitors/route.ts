// The competitor engine: one input, and a profile per competitor from its own page.
//
// Without a search key the engine cannot discover competitors, so it does not pretend to: it
// takes the URLs it is given, reads each page, and returns what the page states with the
// sentence, what it implies with the reason, and what nobody can tell from outside as unknown.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { auditSite, parseHtml } from "../../../lib/analyze/site";
import { profileFromPage } from "../../../lib/competitors/profile";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: { projectId?: string; urls?: string[] };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const projectId = String(body.projectId ?? "").trim();
  const urls = (body.urls ?? []).map((u) => String(u ?? "").trim()).filter(Boolean).slice(0, 8);
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });
  if (urls.length === 0) return NextResponse.json({ ok: false, code: "missing_urls", message: "محتاج لينك منافس واحد على الأقل." }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const project = await sb.from("projects").select("id").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) return NextResponse.json({ ok: false, code: "project_read_failed", message: humanError(project.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  if (!project.data) return NextResponse.json({ ok: false, code: "project_not_found" }, { status: 404 });

  const profiles: Array<Record<string, unknown>> = [];
  const failed: Array<{ url: string; reason: string }> = [];

  for (const raw of urls) {
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,*/*" }, redirect: "follow" });
      if (!res.ok) {
        failed.push({ url, reason: `الصفحة رجّعت ${res.status}` });
        continue;
      }
      const html = await res.text();
      const facts = parseHtml(html, url);
      const audit = auditSite(facts);
      profiles.push({ ...profileFromPage(audit.facts), fetched_at: new Date().toISOString() });
    } catch (err) {
      failed.push({ url, reason: (err instanceof Error ? err.message : String(err)).slice(0, 140) });
    }
  }

  return NextResponse.json({ ok: true, profiles, failed, note: "البروفايل مبني على الصفحة بس — مفيش تخمين لميزانية ولا مبيعات." });
}
