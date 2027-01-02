// سجل التسليمات: كل محاولة بحالتها، وكود الاستجابة، ورقم المحاولة، ووقتها.
//
// الصف هنا هو الحقيقة: «نجح» أو «فشل» بعد كام محاولة، مش إحساس. التاجر بيفتح الشاشة عشان يعرف
// الـendpoint بيستقبل ولا لأ، مش عشان يشوف عدد.
import { NextResponse } from "next/server";
import { isConfigured } from "@/lib/config";
import { humanWriteError } from "@/lib/ui/error-text";
import { fail, pickWorkspace } from "@/lib/webhooks/route-helpers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "السيرفر مش متظبط.");
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const picked = await pickWorkspace(request, url.searchParams.get("workspace") ?? "", false);
  if (!picked.ok) return picked.response;

  const read = await picked.sb
    .from("webhook_deliveries")
    .select("id,event,event_id,status,attempts,max_attempts,last_status_code,last_error,next_attempt_at,first_attempt_at,delivered_at,created_at")
    .eq("endpoint_id", id)
    .eq("workspace_id", picked.workspaceId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (read.error) return fail(500, "deliveries_read_failed", humanWriteError(read.error));

  const rows = (read.data ?? []) as Array<{ status: string }>;
  const counts = rows.reduce<Record<string, number>>((sum, row) => {
    sum[row.status] = (sum[row.status] ?? 0) + 1;
    return sum;
  }, {});
  return NextResponse.json({ ok: true, counts, deliveries: read.data ?? [] });
}
