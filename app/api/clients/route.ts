// The merchant's own clients, written through one door.
//
// The screen inserted the row itself, with `country: draft.country.trim()` — free text. The column is an
// ISO code of two letters, so «Egypt» came back as a refusal that named `clients_country_check`: a
// sentence about a constraint, for a person who typed her own country. The code is resolved here, and a
// value that is not a country is refused by name with the list to pick from.
import { requireEditor } from "@/lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { humanWriteError } from "@/lib/ui/error-text";
import { cookieWorkspace, resolveWorkspace } from "@/lib/api/workspace-choice";
import { COUNTRIES, countryCode } from "@/lib/clients/country";

export const dynamic = "force-dynamic";

function bearer(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const resolved = await workspaceFor(sb, request);
  if ("error" in resolved) return resolved.error;
  // العميل بيتكتب على المتجر: العضو المشاهد بيقرا القايمة ومابيضيفش.
  const allowed = await requireEditor(request, resolved.workspaceId);
  if (!allowed.ok) return allowed.response;

  // A window, not the whole book: the free Worker dies on one answer that carries every client, and a
  // merchant with a thousand of them scrolls the recent ones anyway.
  const rows = await sb
    .from("clients")
    .select("id,name,country,currency,notes,created_at")
    .eq("workspace_id", resolved.workspaceId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(40);
  if (rows.error) return NextResponse.json({ ok: false, code: "read_failed", message: humanWriteError(rows.error, "العملاء ماتقروش — جرّب تحديث الصفحة.") }, { status: 400 });
  return NextResponse.json({ ok: true, clients: rows.data ?? [], countries: COUNTRIES });
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "Supabase مش متظبط." }, { status: 500 });
  const token = bearer(request);
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: { name?: unknown; country?: unknown; currency?: unknown; notes?: unknown; workspaceId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  if (!name) return NextResponse.json({ ok: false, code: "missing_name", message: "اسم العميل مطلوب.", field: "name", value: body.name, reason: "مطلوب" }, { status: 400 });

  // The country is a code, whatever the person typed: «مصر» and «Egypt» are both EG, and neither reaches the
  // column as text. A value that is not a country is named with the list, before the write.
  const country = countryCode(body.country);
  if (country === "bad") {
    return NextResponse.json(
      {
        ok: false,
        code: "bad_country",
        message: `البلد: «${String(body.country).slice(0, 40)}» مش معروف — اختار من القايمة (${COUNTRIES.slice(0, 6).map((c) => c.label).join(" · ")} …) أو اكتب كود من حرفين زي EG.`,
        field: "country",
        value: body.country,
        reason: "كود ISO من حرفين، أو اسم من القايمة",
      },
      { status: 400 },
    );
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const resolved = await workspaceFor(sb, request);
  if ("error" in resolved) return resolved.error;

  const currency = typeof body.currency === "string" && body.currency.trim() ? body.currency.trim().toUpperCase().slice(0, 3) : null;
  const inserted = await sb
    .from("clients")
    .insert({
      workspace_id: resolved.workspaceId,
      name,
      country,
      currency,
      notes: typeof body.notes === "string" && body.notes.trim() ? body.notes.trim().slice(0, 1000) : null,
    })
    .select("id,name,country,currency,notes,created_at");
  if (inserted.error) return NextResponse.json({ ok: false, code: "write_failed", message: humanWriteError(inserted.error, "العميل ماتضافش — جرّب تاني.") }, { status: 400 });
  // Read back: a policy that refuses answers with no error and no row.
  const saved = ((inserted.data ?? []) as unknown[]).length;
  if (!saved) return NextResponse.json({ ok: false, code: "not_saved", message: "العميل ماتضافش — مفيش صف رجع من القاعدة." }, { status: 403 });

  return NextResponse.json({ ok: true, client: (inserted.data as unknown[])[0] });
}

/** Which shop this write lands in, resolved the way every other write resolves it. */
async function workspaceFor(
  sb: { auth: { getUser: () => Promise<{ data: { user: { id: string } | null }; error: unknown }> }; from: (table: string) => any },
  request: Request,
): Promise<{ workspaceId: string } | { error: NextResponse }> {
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) {
    return { error: NextResponse.json({ ok: false, code: "not_authenticated", message: "الجلسة مش صالحة." }, { status: 401 }) };
  }
  const memberships = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  if (memberships.error) {
    return { error: NextResponse.json({ ok: false, code: "workspace_read_failed", message: humanWriteError(memberships.error, "مقدرناش نتأكد من مساحة العمل.") }, { status: 400 }) };
  }
  const resolved = resolveWorkspace({
    explicit: request.headers.get("x-workspace-id"),
    cookie: cookieWorkspace(request.headers.get("cookie")),
    memberships: ((memberships.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>).map((row) => ({
      workspaceId: String(row.workspace_id ?? ""),
      role: String(row.role ?? ""),
    })),
  });
  if (!resolved.ok) return { error: NextResponse.json({ ok: false, code: "no_workspace", message: resolved.message }, { status: resolved.status }) };
  return { workspaceId: resolved.workspaceId };
}
