// Who is asking, and which workspaces are theirs.
//
// The studio's pickers read with the server's own key, so a session on its own is not enough: the
// workspace they read has to be one the caller belongs to. Without that check a member of one
// workspace reads another merchant's catalogue by putting that page's id in `?landing=` — the key
// does what the request says, and the request is the caller's to write.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";
import { gateForToken } from "../mfa/server";
import type { Caller } from "./workspace-ownership";
import { canEditWorkspace, ownsWorkspace } from "./workspace-ownership";

export type { Caller };
export { canEditWorkspace, ownsWorkspace } from "./workspace-ownership";

/** The caller's id and workspaces, or the response that ends the request. */
export async function callerOf(request: Request): Promise<{ ok: true; caller: Caller } | { ok: false; response: NextResponse }> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return { ok: false, response: NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 }) };
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return { ok: false, response: NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 }) };
  // المصادقة الثانية: حساب مفعّل وجلسته لسه ما عدّتش التحقق بياخد 403 باسمه، مش بيانات ولا صفحة فاضية.
  // الحساب اللي مش مفعّل بيمرّ زي الأول، والبوابة اللي وقعت (ميجريشن لسه) بتعدّي — النظام مايقفش.
  const mfa = await gateForToken(token, sb);
  if (!mfa.allowed) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, code: mfa.code, message: mfa.message }, { status: mfa.status }),
    };
  }
  // The role comes back with the membership: a viewer reads the shop and does not change it, and a guard
  // that only knew «is a member» could not tell the two apart.
  const rows = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  // A failed read is not «this person belongs to nothing»: it used to fall through to a 403 that said
  // the page was not theirs, when the truth was that the database did not answer. Two different facts,
  // two different answers.
  if (rows.error) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, code: "membership_read_failed", message: `مقدرناش نتأكد من عضويتك في المساحة — ${rows.error.message}` },
        { status: 500 },
      ),
    };
  }
  const memberships = ((rows.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>)
    .map((row) => ({ workspaceId: String(row.workspace_id ?? ""), role: String(row.role ?? "") }))
    .filter((row) => row.workspaceId !== "");
  const workspaceIds = memberships.map((row) => row.workspaceId);
  const editorWorkspaceIds = memberships.filter((row) => row.role === "owner" || row.role === "editor").map((row) => row.workspaceId);
  return { ok: true, caller: { userId: who.data.user.id, workspaceIds, editorWorkspaceIds } };
}

/**
 * الحارس اللي راوت كتابة بيعدّي منه لما الصفحة/المتجر مش معروف قبل القراية: جلسة، عضوية، حق تعديل.
 *
 * `callerOf` بتقول «عضو»، و`editorOf` البوليانية بتقول «الدور ده بيعدّل» — الدالة دي بتجمع الاتنين في
 * نداء واحد، فمفيش راوت بيفحص عضوية وبس وينسى الدور.
 */
export async function requireEditor(
  request: Request,
  workspaceId: string,
): Promise<{ ok: true; caller: Caller } | { ok: false; response: NextResponse }> {
  const guard = await callerOf(request);
  if (!guard.ok) return guard;
  const wanted = String(workspaceId ?? "").trim();
  if (wanted === "" || !ownsWorkspace(guard.caller, wanted)) return { ok: false, response: forbiddenWorkspace() };
  if (!canEditWorkspace(guard.caller, wanted)) return { ok: false, response: forbiddenEdit() };
  return { ok: true, caller: guard.caller };
}

/**
 * الكتابة مش عضوية.
 *
 * الراوتات دي كانت بتسأل «إنت عضو؟» وبس، وعضو مشاهدة بيقرا المتجر ومايعدّلش فيه — فكان بيغيّر سعر أو
 * يقفل المتجر أو يمسح إضافة، وده خرق فلوس مش بند صلاحيات. القاعدة هنا مرة واحدة: `owner` أو `editor`.
 */
export function editorOf(memberships: Array<{ workspaceId: string; role: string }>, workspaceId: string | null | undefined): boolean {
  const wanted = String(workspaceId ?? "").trim();
  if (!wanted) return false;
  const found = memberships.find((row) => row.workspaceId === wanted);
  return found?.role === "owner" || found?.role === "editor";
}

/** 403 for a write in a workspace where the caller is only a viewer — a different fact from «not yours». */
export function forbiddenEdit(): NextResponse {
  return NextResponse.json(
    { ok: false, code: "workspace_read_only", message: "مش من حقك تعدّل في المساحة دي — تحتاج صلاحية تعديل (مالك أو محرّر)." },
    { status: 403 },
  );
}

/** 403 for a workspace the caller is not a member of — the same answer whichever route asks. */
export function forbiddenWorkspace(): NextResponse {
  return NextResponse.json({ ok: false, code: "workspace_forbidden", message: "الصفحة دي مش في مساحة عمل تابعة لحسابك." }, { status: 403 });
}
