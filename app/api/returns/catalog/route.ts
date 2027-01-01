// What can be returned: the shop's own products and the options they are sold in.
//
// A return line points at a variant, not at a name typed by hand, because the restock on «مستلم» has to
// put the pieces back on the option they left from. The list is read under the caller's token, so it is
// their shop's catalogue and nobody else's.
import { NextResponse } from "next/server";
import { liveRows } from "@/lib/api/live-rows";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { humanError } from "@/lib/ui/error-text";
import { callerOf } from "@/lib/api/workspace-guard";
import { resolveReportWorkspace } from "@/lib/api/report-workspace";
import { activeWorkspaceId } from "@/lib/workspaces/active";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, message: "السيرفر مش متظبّط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, message: "محتاج تسجيل دخول." }, { status: 401 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // المساحة بتتحل من نفس دالة التقارير، والفلتر في الاستعلام نفسه: العضو في متجرين كان بيشوف كتالوج
  // وأوردرات المتجر التاني في نفس القايمة.
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked: new URL(request.url).searchParams.get("workspace"),
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return NextResponse.json({ ok: false, code: resolved.code, message: resolved.message }, { status: resolved.status });
  const workspaceId = resolved.id;

  const read = await liveRows(
    () =>
      sb
        .from("store_products")
        .select("id,name,price,store_variants(id,label,stock)")
        .eq("workspace_id", workspaceId)
        .eq("active", true)
        .is("deleted_at", null)
        .order("name")
        // A picker shows a page of the shelf, not the whole catalogue: the screen searches to narrow it.
        .limit(40),
    () =>
      sb
        .from("store_products")
        .select("id,name,price,store_variants(id,label,stock)")
        .eq("workspace_id", workspaceId)
        .eq("active", true)
        .order("name")
        .limit(40),
  );

  if (read.error) {
    return NextResponse.json({ ok: false, message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  }

  const products = ((read.data ?? []) as Array<{
    id: string;
    name: string;
    price: number | null;
    store_variants: Array<{ id: string; label: string; stock: number | null }> | null;
  }>).map((product) => ({
    id: product.id,
    name: product.name,
    price: product.price,
    variants: (product.store_variants ?? []).map((variant) => ({ id: variant.id, label: variant.label, stock: variant.stock })),
  }));

  return NextResponse.json({ ok: true, products });
}
