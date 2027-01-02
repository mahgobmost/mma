// A merchant's own photo or video, from her phone, into the landing page she is writing.
//
// The file goes to the public `landing-media` bucket under her workspace id, and the answer is the
// URL to paste into the page. Nothing here trusts the client's idea of who she is: the token is the
// session's, and the storage policy checks the workspace folder against the profile row.
//
// GET lists what the workspace already uploaded, so a file is uploaded once and reused — and so a
// page that was refreshed in the middle of an upload can find the file that finished without her.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { checkMedia, kindOfPath } from "../../../../lib/landing/media";
// الكتابة في التخزين بمفتاح الخدمة، من المكان الوحيد المسموح له يقرا المفتاح (`public-reader`).
import { storageWriter } from "../../../../lib/landing/public-reader";
import { cookieWorkspace, resolveWorkspace } from "@/lib/api/workspace-choice";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

const BUCKET = "landing-media";


/** The session's token, or null. Both verbs need it: reading a library is reading her workspace. */
async function workspaceOf(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return { error: NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 }) } as const;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return { error: NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 }) } as const;
  // The upload's shop: named by the screen, or the one the person picked, or their only editable shop.
  // It used to be the first membership row — the same «write into whichever shop came back first» that
  // the products route had, with a viewer passing the check.
  const memberRows = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  if (memberRows.error) {
    return { error: NextResponse.json({ ok: false, code: "membership_read_failed", message: "مقدرناش نتأكد من عضويتك — جرّبي تاني." }, { status: 500 }) } as const;
  }
  const resolved = resolveWorkspace({
    explicit: request.headers.get("x-workspace-id"),
    cookie: cookieWorkspace(request.headers.get("cookie")),
    memberships: ((memberRows.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>).map((row) => ({
      workspaceId: String(row.workspace_id ?? ""),
      role: String(row.role ?? ""),
    })),
  });
  if (!resolved.ok) return { error: NextResponse.json({ ok: false, code: resolved.code, message: resolved.message }, { status: resolved.status }) } as const;
  const workspaceId = resolved.workspaceId;
  return { sb, workspaceId } as const;
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = await workspaceOf(request);
  if ("error" in auth) return auth.error;
  const { sb, workspaceId } = auth;
  // رفع/مسح صورة على متجر تعديل، مش قراية: العضو المشاهد مابيرفعش ولا يمسح.
  const allowed = await requireEditor(request, workspaceId);
  if (!allowed.ok) return allowed.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ ok: false, code: "no_file", message: "مفيش ملف في الطلب" }, { status: 400 });

  // One rule for the phone and the server: the same type list and the same size ceiling.
  const wantedRaw = String(form.get("kind") ?? "both");
  const wanted = wantedRaw === "image" || wantedRaw === "video" ? wantedRaw : "both";
  const checked = checkMedia({ type: file.type, name: file.name, size: file.size }, wanted);
  if (!checked.ok) {
    return NextResponse.json({ ok: false, code: checked.code, message: checked.message }, { status: checked.code === "too_large" ? 413 : 415 });
  }

  const name = `${workspaceId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${checked.ext}`;
  const put = await storageWriter().storage.from(BUCKET).upload(name, file, { contentType: checked.mime, upsert: false });
  if (put.error) {
    // The bucket's own ceiling is the platform's; a file under our limit can still be over it.
    const overBucket = /size|too large|exceeded|maximum/i.test(put.error.message);
    // الرفع بقى للمحرر+ بس في القاعدة. الـviewer بيوصله رفض سياسة، ورسالة «الرفع فشل: …» بنص القاعدة
    // الإنجليزي مابتقولوش ليه ولا إيه اللي يعمله. الحالة دي ليها جملة واحدة تقول السبب والبديل.
    const refused = /row-level security|permission denied|not authorized|42501/i.test(put.error.message);
    return NextResponse.json(
      {
        ok: false,
        code: refused ? "upload_forbidden" : overBucket ? "too_large" : "upload_failed",
        message: refused
          ? "مالكش صلاحية الرفع — المحرر أو المالك بس. اطلب من صاحب المساحة يرفعلك الصورة أو يديك صلاحية تعديل."
          : overBucket
            ? "الملف أكبر من الحد المسموح للتخزين — صغّره وارفع تاني"
            : "الرفع مامشيش — جرّب تاني، ولو الملف كبير صغّره الأول.",
      },
      { status: refused ? 403 : 400 },
    );
  }

  const pub = sb.storage.from(BUCKET).getPublicUrl(name);
  return NextResponse.json({
    ok: true,
    url: pub.data.publicUrl,
    path: name,
    bytes: file.size,
    kind: checked.kind,
    type: checked.mime,
  });
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = await workspaceOf(request);
  if ("error" in auth) return auth.error;
  const { sb, workspaceId } = auth;
  // رفع/مسح صورة على متجر تعديل، مش قراية: العضو المشاهد مابيرفعش ولا يمسح.
  const allowed = await requireEditor(request, workspaceId);
  if (!allowed.ok) return allowed.response;

  const url = new URL(request.url);
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") ?? 100)));
  const listed = await sb.storage.from(BUCKET).list(workspaceId, {
    limit,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (listed.error) return NextResponse.json({ ok: false, code: "list_failed", message: humanError(listed.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });

  const items = (listed.data ?? [])
    .filter((row) => row.name && !row.name.endsWith("/"))
    .map((row) => {
      const path = `${workspaceId}/${row.name}`;
      const meta = (row.metadata ?? {}) as { size?: number; mimetype?: string };
      return {
        path,
        name: row.name,
        url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,
        bytes: Number(meta.size ?? 0),
        type: meta.mimetype ?? "",
        kind: kindOfPath(row.name),
        createdAt: row.created_at ?? row.updated_at ?? null,
      };
    })
    .filter((row) => row.kind !== null);

  return NextResponse.json({ ok: true, items });
}

export async function DELETE(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = await workspaceOf(request);
  if ("error" in auth) return auth.error;
  const { sb, workspaceId } = auth;
  // رفع/مسح صورة على متجر تعديل، مش قراية: العضو المشاهد مابيرفعش ولا يمسح.
  const allowed = await requireEditor(request, workspaceId);
  if (!allowed.ok) return allowed.response;

  let body: { paths?: unknown };
  try {
    body = (await request.json()) as { paths?: unknown };
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const asked = Array.isArray(body.paths) ? body.paths.filter((row): row is string => typeof row === "string") : [];
  if (!asked.length) return NextResponse.json({ ok: false, code: "no_paths", message: "مفيش ملفات محددة" }, { status: 400 });

  // Only inside the caller's own folder. A path from another workspace is refused by name, not
  // silently skipped: a delete that quietly did nothing is worse than one that says no.
  const prefix = `${workspaceId}/`;
  const foreign = asked.filter((path) => !path.startsWith(prefix) || path.includes(".."));
  if (foreign.length) {
    return NextResponse.json({ ok: false, code: "outside_workspace", message: "ملفات مش بتاعت المتجر ده", paths: foreign.slice(0, 10) }, { status: 403 });
  }
  const names = asked.map((path) => path.slice(prefix.length));

  const removed = await storageWriter().storage.from(BUCKET).remove(names.map((name) => `${workspaceId}/${name}`));
  if (removed.error) {
    return NextResponse.json({ ok: false, code: "delete_failed", message: humanError(removed.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  }

  // What storage says it removed is not the same as what is gone: the list is read again, and only a
  // file that is absent from it counts as deleted.
  const after = await sb.storage.from(BUCKET).list(workspaceId, { limit: 1000 });
  if (after.error) {
    return NextResponse.json({ ok: false, code: "confirm_failed", message: humanError(after.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  }
  const still = new Set((after.data ?? []).map((row) => row.name));
  const left = names.filter((name) => still.has(name));
  if (left.length) {
    return NextResponse.json({ ok: false, code: "still_there", message: "الملف لسه موجود بعد الحذف", paths: left.map((name) => `${prefix}${name}`) }, { status: 409 });
  }
  return NextResponse.json({ ok: true, deleted: names.map((name) => `${prefix}${name}`) });
}
