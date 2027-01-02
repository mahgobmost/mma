// The one call a v1 route makes: prove the key in the database, shape the rows, answer.
//
// The database is the only thing that can prove a key without a session: the caller has no token, and
// `organization_api_keys` is closed to `anon` on purpose. `api_v1_read` (0490) is granted to `anon` and
// answers for one key only, so this file needs no service role and holds no secret.
//
// A function that is missing (the migration not applied yet) is not "no data": it is answered as an
// unavailable API, because an empty list over a missing function reads as "you have no orders".
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { keyedCall, readLimit, shapeOrder, shapeProduct, type KeyProblem } from "./key-request";

export type Resource = "me" | "orders" | "products";

function refusal(problem: KeyProblem) {
  return NextResponse.json({ ok: false, code: problem.code, message: problem.message }, { status: problem.status });
}

export async function readResource(request: Request, resource: Resource): Promise<Response> {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const keyed = keyedCall(request.headers);
  if (!keyed.ok) return refusal(keyed.problem);

  const url = new URL(request.url);
  const workspace = (request.headers.get("x-workspace-id") ?? url.searchParams.get("workspace") ?? "").trim();
  const limit = readLimit(url.searchParams.get("limit"));

  // The anon client carries no session: the key is the whole credential, and the function is the whole
  // gate. Nothing here reads a table directly.
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("api_v1_read", {
    p_hash: keyed.call.hash,
    p_workspace: workspace || null,
    p_resource: resource,
    p_limit: limit,
  });

  if (error) {
    // The message names the function, never the key or the hash.
    const missing = /could not find the function|does not exist|schema cache/i.test(error.message);
    return NextResponse.json(
      {
        ok: false,
        code: missing ? "api_not_installed" : "api_read_failed",
        message: missing
          ? "واجهة الـAPI لسه ماتركّبتش على القاعدة — المفتاح سليم، والدالة اللي بتقرا مش موجودة."
          : "القراية فشلت — جرّب تاني.",
      },
      { status: missing ? 503 : 502 },
    );
  }

  const answer = (data ?? null) as Record<string, unknown> | null;
  // `null` is the function's answer for a key that does not stand. The middleware already refused that
  // case, so this is the second gate: a hash that stopped being valid between the two calls.
  if (!answer) return refusal({ status: 401, code: "api_key_rejected", message: "المفتاح ده مش صالح — يا إما ملغي، يا إما مش تابع للمساحة اللي الطلب بيطلبها." });

  if (answer.ok !== true) {
    return NextResponse.json({ ok: false, code: String(answer.code ?? "unknown_resource") }, { status: 400 });
  }

  if (resource === "me") {
    return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
  }

  const rows = Array.isArray(answer.rows) ? (answer.rows as Record<string, unknown>[]) : [];
  const shaped = resource === "orders" ? rows.map(shapeOrder) : rows.map(shapeProduct);
  return NextResponse.json(
    { ok: true, resource, workspace_id: answer.workspace_id ?? null, limit, count: shaped.length, rows: shaped },
    { headers: { "Cache-Control": "no-store" } },
  );
}
