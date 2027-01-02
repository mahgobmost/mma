// The agent builder: a new agent is a definition plus one active prompt version,
// which is exactly what the run route needs to put it in the chain.
import { requireEditor } from "@/lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { auditRow, deletionRow, versionRow } from "../../../lib/audit/events";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { humanError, humanWriteError } from "../../../lib/ui/error-text";
import { activeWorkspaceFor } from "@/lib/workspaces/server";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

type Body = {
  action?: "create" | "delete";
  name?: string;
  mission?: string;
  role?: string;
  prompt?: string;
  inputs?: string;
  successCriteria?: string;
  memory?: string;
  validation?: string;
  tests?: string;
  retry?: string;
  approval?: string;
  escalation?: string;
  id?: string;
};

function lines(value: string | undefined): string[] {
  return String(value ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/agents");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Which workspace, and therefore which project. This read had no workspace filter at all: it took the
  // newest project of any workspace the caller belongs to and then wrote the agent into it — a write in
  // another client's workspace on an agency account, not just a wrong list.
  const workspace = await activeWorkspaceFor(request, sb);
  if (workspace.error) return NextResponse.json({ ok: false, code: "workspace_read_failed", message: "مقدرناش نقرا مساحة العمل — جرّب تحديث الصفحة." }, { status: 400 });
  if (!workspace.id) return NextResponse.json({ ok: false, code: "no_workspace", message: "حسابك مش مربوط بمساحة عمل." }, { status: 409 });
  // الوكيل بيتكتب على المساحة: عضو مشاهد مابيضيفش وكيل ولا يمسحه.
  const allowed = await requireEditor(request, workspace.id);
  if (!allowed.ok) return allowed.response;
  const { data: project } = await sb.from("projects").select("workspace_id,organization_id").eq("workspace_id", workspace.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!project) return NextResponse.json({ ok: false, code: "no_project", message: "مفيش مشروع في المساحة دي — اعمل مشروع الأول." }, { status: 409 });
  const workspaceId = (project as { workspace_id: string }).workspace_id;
  const organizationId = (project as { organization_id: string }).organization_id;

  if (body.action === "delete") {
    if (!body.id) return NextResponse.json({ ok: false, code: "missing_id" }, { status: 400 });
    const read = await sb.from("agent_definitions").select("is_builtin").eq("id", body.id).maybeSingle();
    if (read.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanError(read.error, "الوكلاء ماتقروش — جرّب تحديث الصفحة.") }, { status: 400 });
    if (!read.data) return NextResponse.json({ ok: false, code: "not_found" }, { status: 404 });
    if ((read.data as { is_builtin: boolean }).is_builtin) {
      return NextResponse.json({ ok: false, code: "builtin_readonly", message: "الوكلاء المدمجين مش بيتحذفوا من هنا." }, { status: 400 });
    }
    const full = await sb.from("agent_definitions").select("id,key,name,order_no,is_builtin").eq("id", body.id).maybeSingle();
    // A policy that hides the row answers with zero rows and no error: without `.select()` the route
    // says «deleted» about a row that is still there.
    const del = await sb.from("agent_definitions").update({ deleted_at: new Date().toISOString() }).eq("id", body.id).select("id");
    if (del.error) return NextResponse.json({ ok: false, code: "delete_failed", message: humanWriteError(del.error, "الوكيل ماتشالش — جرّب تاني.") }, { status: 400 });
    if (!(del.data ?? []).length) return NextResponse.json({ ok: false, code: "delete_refused", message: "الوكيل ماتحذفش — الصلاحية منعت الكتابة." }, { status: 403 });
    // A deletion keeps the row's last state: after this there is nothing left to read. The audit row is
    // the record of it, so a write that did not land is said out loud rather than assumed.
    const audited = await sb.from("audit_log").insert(deletionRow("agent_definition", body.id, full.data ?? null, workspaceId, null)).select("id");
    if (audited.error || !(audited.data ?? []).length) console.error(`agents: delete_audit_not_written: ${audited.error?.message ?? "no row"}`);
    return NextResponse.json({ ok: true, deleted: body.id });
  }

  const name = String(body.name ?? "").trim();
  const prompt = String(body.prompt ?? "").trim();
  if (!name) return NextResponse.json({ ok: false, code: "missing_name", message: "الوكيل محتاج اسم." }, { status: 400 });
  if (prompt.length < 120) {
    return NextResponse.json({ ok: false, code: "prompt_too_short", message: `البرومت ${prompt.length} حرف — أقل من 120، ومش هيعرف يشتغل بيه.` }, { status: 400 });
  }

  const roster = await sb.from("agent_definitions").select("key,order_no").is("deleted_at", null).order("order_no", { ascending: false }).limit(1);
  if (roster.error) return NextResponse.json({ ok: false, code: "roster_read_failed", message: humanError(roster.error, "قايمة الوكلاء ماتقروش — جرّب تحديث الصفحة.") }, { status: 400 });
  const top = (roster.data ?? [])[0] as { order_no: number } | undefined;
  const orderNo = (top?.order_no ?? 0) + 10;
  const key = `custom-${Date.now().toString(36)}`;

  const def = await sb
    .from("agent_definitions")
    .insert({ workspace_id: workspaceId, organization_id: organizationId, key, name, order_no: orderNo, is_builtin: false })
    .select("id")
    .single();
  if (def.error) return NextResponse.json({ ok: false, code: "definition_failed", message: humanWriteError(def.error, "الوكيل ماتضافش — جرّب تاني.") }, { status: 400 });

  const version = await sb.from("agent_versions").insert({
    workspace_id: workspaceId,
    organization_id: organizationId,
    agent_definition_id: def.data.id,
    version: 1,
    mission: String(body.mission ?? "").trim() || null,
    role: String(body.role ?? "").trim() || null,
    business_goal: String(body.mission ?? "").trim() || null,
    inputs: lines(body.inputs),
    success_criteria: lines(body.successCriteria),
    // The three fields the spec lists beside the prompt. Empty means "not stated", not "none" — the
    // difference matters when someone later asks what an agent was supposed to remember.
    memory: lines(body.memory).length ? lines(body.memory) : null,
    validation: lines(body.validation).length ? lines(body.validation) : null,
    tests: lines(body.tests).length ? lines(body.tests) : null,
    retry: lines(body.retry).length ? lines(body.retry) : null,
    approval: lines(body.approval).length ? lines(body.approval) : null,
    escalation: lines(body.escalation).length ? lines(body.escalation) : null,
    source_text: prompt,
    is_active: true,
  }).select("id");
  if (version.error) {
    await sb.from("agent_definitions").delete().eq("id", def.data.id).select("id");
    return NextResponse.json({ ok: false, code: "version_failed", message: humanWriteError(version.error, "نسخة البرومت ماتكتبتش — جرّب تاني.") }, { status: 400 });
  }
  if (!(version.data ?? []).length) {
    // No row came back: the definition exists with no prompt version, which is an agent that cannot run.
    await sb.from("agent_definitions").delete().eq("id", def.data.id).select("id");
    return NextResponse.json({ ok: false, code: "version_failed", message: "نسخة البرومت ماتكتبتش — الصلاحية منعت الكتابة، والوكيل ماتضافش." }, { status: 403 });
  }

  // The agent and its first prompt version are two events: the spec lists prompt and version, and a
  // prompt that appeared without a version row is exactly what was missing before.
  const audited = await sb.from("audit_log").insert([
    auditRow({ action: "agent.created", entity: "agent_definition", entityId: def.data.id, after: { key, name, orderNo }, workspaceId }),
    versionRow("prompt", def.data.id, 1, { chars: prompt.length, agent_key: key }, workspaceId, null),
  ]).select("id");
  if (audited.error || !(audited.data ?? []).length) console.error(`agents: create_audit_not_written: ${audited.error?.message ?? "no row"}`);

  return NextResponse.json({ ok: true, id: def.data.id, key, orderNo, promptChars: prompt.length });
}
