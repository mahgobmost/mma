// أدوات الراوتات الأربعة: عميل بجلسة المتصل، والمساحة اللي بيتكلم عنها، والرد الموحّد.
//
// المساحة مش بتتخمّن من البيانات: المتصل بيسمّيها، أو تكون المساحة الوحيدة اللي يقدر يكتب فيها —
// وإلا الطلب بيترفض بسبب مكتوب بدل ما يكتب في متجر غلط.
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { callerOf, canEditWorkspace, type Caller } from "@/lib/api/workspace-guard";

export function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export function tokenOf(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

export function userClient(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export type WorkspacePick = { ok: true; workspaceId: string; caller: Caller; token: string; sb: SupabaseClient } | { ok: false; response: NextResponse };

/**
 * المساحة المطلوبة: من الجسم/الهيدر، أو الوحيدة القابلة للتعديل. `write=false` بتقبل مساحة المتصل
 * بيقرا فيها (المشاهد بيشوف الـendpoints)، و`write=true` بتشترط دور تعديل.
 */
export async function pickWorkspace(request: Request, asked: string, write: boolean): Promise<WorkspacePick> {
  const token = tokenOf(request);
  if (!token) return { ok: false, response: fail(401, "not_authenticated", "محتاج تسجيل دخول.") };

  const caller = await callerOf(request);
  if (!caller.ok) return { ok: false, response: caller.response };

  const editable = caller.caller.editorWorkspaceIds ?? [];
  const readable = caller.caller.workspaceIds ?? editable;
  const pool = write ? editable : readable;
  const workspaceId = asked.trim() || (pool.length === 1 ? String(pool[0]) : "");
  if (!workspaceId) {
    return { ok: false, response: fail(400, "workspace_required", write ? "اختار المتجر اللي هتسجّل عليه الـwebhook." : "اختار المتجر الأول.") };
  }
  if (write && !canEditWorkspace(caller.caller, workspaceId)) {
    return { ok: false, response: fail(403, "read_only", "تسجيل الـwebhook محتاج صلاحية تعديل.") };
  }
  if (!write && !pool.map(String).includes(workspaceId)) {
    return { ok: false, response: fail(403, "not_your_workspace", "المتجر ده مش من متاجرك.") };
  }

  return { ok: true, workspaceId, caller: caller.caller, token, sb: userClient(token) };
}
