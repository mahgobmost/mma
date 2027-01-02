import { NextResponse } from "next/server";
import { cookieWorkspace, resolveWorkspace } from "@/lib/api/workspace-choice";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { runPlugin, type PluginRow } from "../../../lib/plugins/run";
import { humanError, humanWriteError } from "../../../lib/ui/error-text";
import { callerOf, canEditWorkspace, editorOf, forbiddenEdit } from "../../../lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

const KINDS = new Set(["source", "channel", "tool", "exporter"]);

function client(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function bearer(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

/**
 * What this server can actually do with a plugin, so the screen does not offer a button that is
 * refused. `plugin_http_off` is a deployment switch, not a fault in the merchant's settings: when it
 * is off, «شغّله» is disabled and the reason is printed, instead of sending a request that fails and
 * showing the merchant a snake_case code.
 */
export async function GET(request: Request) {
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  return NextResponse.json({ ok: true, plugin_http: (process.env.PLUGIN_HTTP ?? "") === "on" });
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/plugins");
  if (blocked) return blocked;
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: { action?: string; id?: string; key?: string; name?: string; kind?: string; description?: string; workspaceId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const sb = client(token);

  if (body.action === "run") {
    if (!body.id) return NextResponse.json({ ok: false, code: "missing_id" }, { status: 400 });
    // **الدور قبل أي حاجة.** التشغيل بيقرا `config` ويبعت سرًّا من البيئة لمضيف. من غير الفحص ده أي
    // عضو مساحة — حتى اللي بيقرا بس — كان يقدر يشغّل بلجن بسره. الفحص هنا زي باقي الأفعال في الملف.
    const allowed = await editorOfPlugin(request, body.id);
    if (!allowed.ok) return allowed.response;
    const read = await sb
      .from("plugins")
      .select("id,workspace_id,organization_id,key,name,kind,config,enabled,deleted_at")
      .eq("id", body.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(read.error, "الإضافات ماتقروش — جرّب تحديث الصفحة.") }, { status: 400 });
    if (!read.data) return NextResponse.json({ ok: false, code: "not_found" }, { status: 404 });
    const plugin = read.data as PluginRow & { enabled: boolean };
    if (!plugin.enabled) {
      // A refused run is still a run. The screen offers «شغّله» on a locked plugin and the same screen
      // promises «التشغيل بيرجع سبب مكتوب», so returning here before anything was written left the
      // merchant pressing the button and reading «0 نداء مسجّل» — the log contradicting the copy.
      const refused = await sb
        .from("plugin_runs")
        .insert({
          workspace_id: plugin.workspace_id,
          organization_id: plugin.organization_id,
          plugin_id: plugin.id,
          ok: false,
          duration_ms: 0,
          error_text: "disabled",
        })
        .select("id");
      return NextResponse.json(
        {
          ok: false,
          code: "disabled",
          logged: !refused.error && Array.isArray(refused.data) && refused.data.length > 0,
          message: "البلاگن مقفول — افتحه الأول. النداء اتسجل في «آخر النداءات» بسبب الرفض.",
        },
        { status: 409 },
      );
    }
    const outcome = await runPlugin(sb, plugin);
    return NextResponse.json({ ...outcome });
  }

  const key = String(body.key ?? "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
  const name = String(body.name ?? "").trim();
  const kind = String(body.kind ?? "").trim();
  if (!key || !name) return NextResponse.json({ ok: false, code: "missing_fields", message: "محتاج مفتاح واسم." }, { status: 400 });
  if (!KINDS.has(kind)) return NextResponse.json({ ok: false, code: "bad_kind", message: "النوع لازم يكون source/channel/tool/exporter." }, { status: 400 });

  // Which shop this plugin belongs to. It used to be «the newest project in the database», which is
  // another tenant's project as soon as anyone else has created one later: a plugin written into a shop
  // the caller has nothing to do with. The shop is named the way every other write names it.
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });
  const memberships = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  if (memberships.error) return NextResponse.json({ ok: false, code: "workspace_read_failed", message: humanWriteError(memberships.error, "مقدرناش نتأكد من مساحة العمل — جرّب تاني.") }, { status: 400 });
  const memberList = ((memberships.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>).map((row) => ({
    workspaceId: String(row.workspace_id ?? ""),
    role: String(row.role ?? ""),
  }));
  const resolved = resolveWorkspace({
    explicit: request.headers.get("x-workspace-id") ?? body.workspaceId ?? null,
    cookie: cookieWorkspace(request.headers.get("cookie")),
    memberships: memberList,
  });
  if (!resolved.ok) return NextResponse.json({ ok: false, code: "no_workspace", message: resolved.message }, { status: resolved.status });
  // إضافة بلاوة على متجر مش بتاعها: العضوية للقراية، والكتابة لأصحاب الصلاحية.
  if (!editorOf(memberList, resolved.workspaceId)) return NextResponse.json({ ok: false, code: "workspace_read_only", message: "مش من حقك تعدّل في المساحة دي — تحتاج صلاحية تعديل (مالك أو محرّر)." }, { status: 403 });
  const space = await sb.from("workspaces").select("id,organization_id").eq("id", resolved.workspaceId).maybeSingle();
  if (space.error) return NextResponse.json({ ok: false, code: "workspace_read_failed", message: humanWriteError(space.error, "مقدرناش نقرا مساحة العمل.") }, { status: 400 });
  const ws = space.data as { id: string; organization_id: string | null } | null;
  if (!ws) return NextResponse.json({ ok: false, code: "no_workspace", message: "مفيش مساحة عمل على الحساب ده." }, { status: 409 });

  // A key that was deleted before still holds the row: `unique (workspace_id, key)` counts it. Adding the
  // same key again brings the old row back — with its run history, which is the reason it was kept.
  const existing = await sb
    .from("plugins")
    .select("id,deleted_at")
    .eq("workspace_id", ws.id)
    .eq("key", key)
    .maybeSingle();
  if (existing.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(existing.error, "الإضافات ماتقروش — جرّب تحديث الصفحة.") }, { status: 400 });
  const found = existing.data as { id: string; deleted_at: string | null } | null;
  if (found && !found.deleted_at) {
    return NextResponse.json({ ok: false, code: "key_taken", message: "فيه إضافة بالمفتاح ده في المتجر — غيّر المفتاح." }, { status: 409 });
  }
  if (found) {
    const back = await sb
      .from("plugins")
      .update({ deleted_at: null, name, kind, description: String(body.description ?? "").trim() || null, updated_at: new Date().toISOString() })
      .eq("id", found.id)
      .select("id");
    if (back.error) return NextResponse.json({ ok: false, code: "insert_failed", message: humanWriteError(back.error, "الإضافة ماتضافتش — جرّب تاني.") }, { status: 400 });
    if (!(back.data ?? []).length) return NextResponse.json({ ok: false, code: "insert_refused", message: "الإضافة ماتضافتش — الصلاحية منعت الكتابة." }, { status: 403 });
    return NextResponse.json({ ok: true, id: found.id, enabled: false, revived: true });
  }

  const insert = await sb
    .from("plugins")
    .insert({ workspace_id: ws.id, organization_id: ws.organization_id, key, name, kind, description: String(body.description ?? "").trim() || null, enabled: false, is_builtin: false })
    .select("id")
    .single();
  if (insert.error) return NextResponse.json({ ok: false, code: "insert_failed", message: humanWriteError(insert.error, "الإضافة ماتضافتش — جرّب تاني.") }, { status: 400 });
  return NextResponse.json({ ok: true, id: insert.data.id, enabled: false });
}

/**
 * إضافة بترجع لمساحة واحدة، والدور بيتحقق قبل الكتابة.
 *
 * PATCH وDELETE بياخدوا معرّف الإضافة وبس، فالحارس لازم يقرا صف الإضافة نفسه — وإلا أي حد عنده المعرّف
 * (أو عضو مشاهدة في نفس المتجر) بيقفل إضافة أو يشيلها.
 */
async function editorOfPlugin(request: Request, pluginId: string): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const caller = await callerOf(request);
  if (!caller.ok) return { ok: false, response: caller.response };
  const read = await client(bearer(request)).from("plugins").select("workspace_id").eq("id", pluginId).maybeSingle();
  if (read.error) {
    return { ok: false, response: NextResponse.json({ ok: false, code: "read_failed", message: humanWriteError(read.error, "مقدرناش نقرا الإضافة — جرّب تاني.") }, { status: 400 }) };
  }
  const workspaceId = (read.data as { workspace_id?: string | null } | null)?.workspace_id ?? null;
  if (!workspaceId) return { ok: false, response: NextResponse.json({ ok: false, code: "plugin_not_found", message: "الإضافة مش موجودة." }, { status: 404 }) };
  if (!canEditWorkspace(caller.caller, workspaceId)) return { ok: false, response: forbiddenEdit() };
  return { ok: true };
}

export async function PATCH(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/plugins");
  if (blocked) return blocked;
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  let body: { id?: string; enabled?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  if (!body.id || typeof body.enabled !== "boolean") return NextResponse.json({ ok: false, code: "missing_fields" }, { status: 400 });
  // تشغيل/إيقاف إضافة بيغيّر سلوك المتجر: بنقرا مساحتها الأول ونتأكد من الدور.
  const owner = await editorOfPlugin(request, body.id);
  if (!owner.ok) return owner.response;
  const upd = await client(token)
    .from("plugins")
    .update({ enabled: body.enabled, updated_at: new Date().toISOString() })
    .eq("id", body.id)
    .is("deleted_at", null)
    .select("id");
  if (upd.error) return NextResponse.json({ ok: false, code: "update_failed", message: humanWriteError(upd.error, "الإضافة ماتغيّرتش — جرّب تاني.") }, { status: 400 });
  // Zero rows and no error is the policy refusing the write: the screen would show the new state on a
  // plugin that never changed.
  if (!(upd.data ?? []).length) return NextResponse.json({ ok: false, code: "update_refused", message: "الإضافة ماتغيّرتش — الصلاحية منعت الكتابة." }, { status: 403 });
  return NextResponse.json({ ok: true, id: body.id, enabled: body.enabled });
}

/**
 * Deleting a plugin keeps the row.
 *
 * `plugin_runs.plugin_id` cascades on delete: a real `delete` takes every run the plugin ever made with
 * it, and the dashboard then shows a merchant a plugin that never ran. The row is marked `deleted_at`,
 * the plugin stops appearing and stops running, and the history stays. Adding the same key again brings
 * the row back with that history.
 */
export async function DELETE(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/plugins");
  if (blocked) return blocked;
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  let body: { id?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }
  const id = String(body.id ?? "").trim();
  if (!id) return NextResponse.json({ ok: false, code: "missing_id", message: "مفيش إضافة محددة." }, { status: 400 });

  const owner = await editorOfPlugin(request, id);
  if (!owner.ok) return owner.response;
  const sb = client(token);
  const marked = await sb
    .from("plugins")
    .update({ deleted_at: new Date().toISOString(), enabled: false, updated_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id");
  if (marked.error) return NextResponse.json({ ok: false, code: "delete_failed", message: humanWriteError(marked.error, "الإضافة ماتشالتش — جرّب تاني.") }, { status: 400 });
  if (!(marked.data ?? []).length) {
    return NextResponse.json({ ok: false, code: "delete_refused", message: "الإضافة ماتشالتش — إما مش موجودة أو الصلاحية منعت." }, { status: 403 });
  }
  // Read back: a policy that refuses comes back as zero rows and no error, and «اتشالت» has to be the
  // database's answer, not this handler's hope.
  const after = await sb.from("plugins").select("id,deleted_at").eq("id", id).maybeSingle();
  const row = after.data as { id: string; deleted_at: string | null } | null;
  if (!row || !row.deleted_at) {
    return NextResponse.json({ ok: false, code: "delete_refused", message: "الإضافة لسه موجودة — المحاولة ماتمّتش." }, { status: 409 });
  }
  return NextResponse.json({ ok: true, id, deleted: true });
}
