// «حفظ» في المحرر: المسودة تتكتب على السيرفر، مش في متصفح واحد.
//
// The editor's settings used to live only in this browser's localStorage, so a merchant who saved,
// closed the laptop and opened the shop on her phone found her work gone. This route writes the same
// settings into the page row they belong to — read, merge, write, read back — so a save is a save
// anywhere, and the read-back refuses to say «اتحفظ» unless the stored value is the one that was sent.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

type PageRow = { id: string; body?: Record<string, unknown> | null };

/** The keys worth echoing back: enough to prove the write, small enough to not repeat the page. */
const PROOF_KEYS = ["theme", "font", "fontSize", "buttonSize", "palette", "order"];

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: { sourceId?: string; options?: Record<string, unknown> };
  try {
    body = (await request.json()) as { sourceId?: string; options?: Record<string, unknown> };
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }
  const sourceId = String(body.sourceId ?? "").trim();
  if (!sourceId) return NextResponse.json({ ok: false, code: "missing_source", message: "مفيش صفحة محددة." }, { status: 400 });
  const incoming = body.options && typeof body.options === "object" ? body.options : {};
  if (!Object.keys(incoming).length) return NextResponse.json({ ok: false, code: "empty_options", message: "مفيش إعدادات تتحفظ." }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const read = await sb.from("landing_pages").select("id,workspace_id,body").eq("id", sourceId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  const row = read.data as PageRow | null;
  if (!row) return NextResponse.json({ ok: false, code: "page_not_found", message: "الصفحة مش موجودة أو مش من حقك تعدّليها." }, { status: 404 });
  // حفظ مسودة على صفحة متجر تعديل: العضو المشاهد مابيحفظش.
  {
    const allowed = await requireEditor(request, String((row as unknown as { workspace_id?: string }).workspace_id ?? ""));
    if (!allowed.ok) return allowed.response;
  }

  // A partial PATCH on a jsonb column replaces it whole. The merge happens here, on the server, from
  // the row as it is right now — never from what the browser thinks the row holds.
  const before = row.body ?? {};
  const beforeKeys = Object.keys(before).length;
  const beforeOptions = (before.options as Record<string, unknown> | undefined) ?? {};
  const nextBody = { ...before, options: { ...beforeOptions, ...incoming } };
  if (Object.keys(nextBody).length < beforeKeys) {
    return NextResponse.json({ ok: false, code: "body_would_shrink", message: "الدمج هيكسر الصفحة — مش هكتب." }, { status: 409 });
  }

  const write = await sb.from("landing_pages").update({ body: nextBody }).eq("id", sourceId).select("id,body");
  if (write.error) return NextResponse.json({ ok: false, code: "write_failed", message: humanWriteError(write.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  if (!((write.data ?? []) as PageRow[]).length) {
    return NextResponse.json({ ok: false, code: "not_writable", message: "مش من حقك تعدّلي الصفحة دي — الحفظ اترفض." }, { status: 403 });
  }

  const verify = await sb.from("landing_pages").select("id,body").eq("id", sourceId).maybeSingle();
  if (verify.error) {
    return NextResponse.json({ ok: false, code: "verify_failed", message: `اتحفظ بس مقدرناش نتأكد — ${humanError(verify.error, "مقدرناش نكمّل الطلب — جرّب تاني.")}` }, { status: 500 });
  }
  const stored = ((verify.data as PageRow | null)?.body?.options as Record<string, unknown> | undefined) ?? {};
  const missing = Object.entries(incoming).filter(([key, value]) => JSON.stringify(stored[key]) !== JSON.stringify(value));
  if (missing.length) {
    return NextResponse.json(
      { ok: false, code: "not_stored", message: `الحفظ ماثبتش في الداتابيز: ${missing.map(([key]) => key).slice(0, 5).join(" · ")}` },
      { status: 409 },
    );
  }
  const proof: Record<string, unknown> = {};
  PROOF_KEYS.forEach((key) => {
    if (key in stored) proof[key] = stored[key];
  });
  return NextResponse.json({ ok: true, sourceId, saved: Object.keys(incoming).length, proof });
}

/** What the editor reads on open: the settings this page actually holds, not a browser's leftovers. */
export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  const sourceId = new URL(request.url).searchParams.get("sourceId") ?? "";
  if (!sourceId) return NextResponse.json({ ok: false, code: "missing_source" }, { status: 400 });
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const read = await sb.from("landing_pages").select("body").eq("id", sourceId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  const options = (((read.data as PageRow | null)?.body?.options as Record<string, unknown> | undefined) ?? {});
  return NextResponse.json({ ok: true, sourceId, options });
}
