// A merchant's own photo, from her phone, into the landing page she is writing.
//
// The file goes to the public `landing-media` bucket under her workspace id, and the answer is the
// URL to paste into the page. Nothing here trusts the client's idea of who she is: the token is the
// session's, and the storage policy checks the workspace folder against the profile row.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ ok: false, code: "no_file" }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ ok: false, code: "empty_file" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ ok: false, code: "too_large", message: "أكبر من ٨ ميجا" }, { status: 413 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ ok: false, code: "bad_type", message: "الصور بس: jpg أو png أو webp أو avif" }, { status: 415 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });
  const member = await sb.from("memberships").select("workspace_id").eq("user_id", who.data.user.id).is("deleted_at", null).limit(1).maybeSingle();
  const workspaceId = (member.data as { workspace_id?: string } | null)?.workspace_id;
  if (!workspaceId) return NextResponse.json({ ok: false, code: "no_workspace" }, { status: 400 });

  const name = `${workspaceId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const put = await sb.storage.from("landing-media").upload(name, file, { contentType: file.type, upsert: false });
  if (put.error) return NextResponse.json({ ok: false, code: "upload_failed", message: put.error.message }, { status: 400 });

  const pub = sb.storage.from("landing-media").getPublicUrl(name);
  return NextResponse.json({ ok: true, url: pub.data.publicUrl, bytes: file.size });
}
