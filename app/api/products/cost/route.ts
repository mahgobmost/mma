// تكلفة الصنف — الرقم اللي بيحوّل «كام قطعة» لـ«بكام».
//
// التكلفة مكانها `product_costs`، مش عمود على المنتج ولا على الخيار: العمودين دول في طريقهم للشيل،
// والصف هنا هو اللي بيفضل. والصف بيمسك **مفتاح واحد بس**:
//   * تكلفة المنتج  → `product_id` مليان و`variant_id` فاضي؛
//   * تكلفة الخيار → `variant_id` مليان و`product_id` **فاضي** (وده الشكل اللي الصفوف الحالية مكتوبة به).
// كتابة الاتنين مع بعض بتعمل صفين لتكلفة واحدة، والقراءة بعدها بتلاقي واحد منهم بس — رقمين مختلفين لنفس
// الصنف على شاشتين.
//
// التكلفة اختيارية: فاضية = «مش متتبَّع»، وبتتشال من الجدول بدل ما تتكتب صفر. صفر معناه «الصنف ببلاش»،
// وده رقم تاني خالص — والتقرير بيفرّق بينهم.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { callerOf } from "../../../../lib/api/workspace-guard";
import { resolveReportWorkspace } from "../../../../lib/api/report-workspace";
import { activeWorkspaceId } from "../../../../lib/workspaces/active";
import { parseMoney } from "../../../../lib/store/price";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

type Body = { workspace?: string; productId?: string; variantId?: string | null; cost?: unknown };

function refuse(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return refuse("not_configured", "Supabase مش متظبط في البيئة.", 500);

  let body: Body;
  try {
    const parsedBody: unknown = await request.json();
    if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) return refuse("bad_body", "الجسم لازم يكون كائن JSON.", 400);
    body = parsedBody as Body;
  } catch {
    return refuse("bad_body", "الجسم مش JSON.", 400);
  }

  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: request.headers.get("authorization") ?? "" } },
  });

  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked: body.workspace ?? null,
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return refuse(resolved.code, resolved.message, resolved.status);
  const workspaceId = resolved.id;
  // القراية بتاعة كل الأعضاء، والكتابة للمحررين بس — نفس قاعدة الجداول، عشان الشاشة مش حارس.
  if (!(guard.caller.editorWorkspaceIds ?? []).includes(workspaceId)) {
    return refuse("not_editor", "مش من حقك تعدّل في المتجر ده — التعديل للمحررين.", 403);
  }

  const productId = String(body.productId ?? "").trim();
  const variantId = body.variantId ? String(body.variantId).trim() : null;
  if (!productId) return refuse("missing_product", "مفيش منتج محدد.", 400);

  // الصنف هو مصدر مساحته: القايمة اللي الشاشة بتقراها ممكن تكون من متجر تاني غير اللي الكوكي بيقول عليه،
  // والكتابة لازم تروح لمتجر المنتج نفسه — بشرط إن المتصل محرر فيه. منتج مش من متاجره = 404، مش كتابة
  // في المكان الغلط.
  const product = await sb.from("store_products").select("id,workspace_id").eq("id", productId).limit(1);
  if (product.error) return refuse("product_read_failed", `مقدرناش نتأكد من المنتج — ${humanError(product.error, "مقدرناش نكمّل الطلب — جرّب تاني.")}`, 500);
  const productRow = ((product.data ?? [])[0] ?? null) as { id?: string; workspace_id?: string | null } | null;
  if (!productRow?.id) return refuse("product_not_found", "المنتج مش موجود في متجر من متاجرك.", 404);
  const productWorkspace = String(productRow.workspace_id ?? "");
  if (productWorkspace !== workspaceId) {
    if (!productWorkspace || !(guard.caller.editorWorkspaceIds ?? []).includes(productWorkspace)) {
      return refuse("product_not_found", "المنتج مش موجود في متجر من متاجرك.", 404);
    }
  }
  const targetWorkspace = productWorkspace || workspaceId;

  if (variantId) {
    const variant = await sb.from("store_variants").select("id,product_id").eq("id", variantId).eq("product_id", productId).limit(1);
    if (variant.error) return refuse("variant_read_failed", `مقدرناش نتأكد من الخيار — ${humanError(variant.error, "مقدرناش نكمّل الطلب — جرّب تاني.")}`, 500);
    if (!(variant.data ?? []).length) return refuse("variant_not_found", "الخيار مش تابع للمنتج ده.", 404);
  }

  // فاضي = مش متتبَّع. `null` و`""` الاتنين «مفيش»، والصفر رقم مقصود.
  const raw = body.cost;
  const empty = raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "");
  const parsed = empty ? null : parseMoney(raw as number | string);
  if (!empty && (parsed === null || !Number.isFinite(parsed) || parsed < 0)) {
    return refuse("bad_cost", "التكلفة لازم تكون رقم صفر أو أكبر.", 400);
  }

  // الصف بمفتاح واحد: الخيار بيمسك `variant_id` وبس، والمنتج بيمسك `product_id` وبس.
  const keyed = sb.from("product_costs").select("id").eq("workspace_id", targetWorkspace);
  const found = variantId
    ? await keyed.eq("variant_id", variantId).is("product_id", null).limit(1)
    : await keyed.eq("product_id", productId).is("variant_id", null).limit(1);
  if (found.error) return refuse("cost_read_failed", `مقدرناش نقرا التكلفة الحالية — ${humanError(found.error, "مقدرناش نكمّل الطلب — جرّب تاني.")}`, 500);
  const existingId = ((found.data ?? [])[0] as { id?: string } | undefined)?.id ?? null;

  if (empty) {
    if (!existingId) return NextResponse.json({ ok: true, workspace: { id: targetWorkspace, source: resolved.source }, cost: null, removed: false });
    const gone = await sb.from("product_costs").delete().eq("id", existingId).eq("workspace_id", targetWorkspace).select("id");
    if (gone.error) return refuse("cost_delete_failed", `مقدرناش نشيل التكلفة — ${humanError(gone.error, "مقدرناش نكمّل الطلب — جرّب تاني.")}`, 500);
    if (!(gone.data ?? []).length) return refuse("cost_not_saved", "التكلفة ماتشالتش — الصف لسه زي ما هو.", 409);
    return NextResponse.json({ ok: true, workspace: { id: targetWorkspace, source: resolved.source }, cost: null, removed: true });
  }

  if (existingId) {
    // `.select()` مش زينة: `update` بيرفضه RLS بيرجع من غير error وصفر صفوف، فالرد كان هيقول «اتحفظت»
    // والرقم زي ما هو.
    const saved = await sb
      .from("product_costs")
      .update({ cost: parsed, updated_at: new Date().toISOString() })
      .eq("id", existingId)
      .eq("workspace_id", targetWorkspace)
      .select("id,cost");
    if (saved.error) return refuse("cost_save_failed", `التكلفة ماتحفظتش — ${humanError(saved.error, "مقدرناش نكمّل الطلب — جرّب تاني.")}`, 500);
    if (!(saved.data ?? []).length) return refuse("cost_not_saved", "التكلفة ماتحفظتش — الصف زي ما هو.", 409);
    return NextResponse.json({ ok: true, workspace: { id: targetWorkspace, source: resolved.source }, cost: parsed, removed: false });
  }

  const inserted = await sb
    .from("product_costs")
    .insert({ workspace_id: targetWorkspace, product_id: variantId ? null : productId, variant_id: variantId ?? null, cost: parsed })
    .select("id,cost");
  if (inserted.error) return refuse("cost_save_failed", `التكلفة ماتحفظتش — ${humanWriteError(inserted.error, "مقدرناش نكمّل الطلب — جرّب تاني.")}`, 500);
  if (!(inserted.data ?? []).length) return refuse("cost_not_saved", "التكلفة ماتحفظتش — مفيش صف اتكتب.", 409);
  return NextResponse.json({ ok: true, workspace: { id: targetWorkspace, source: resolved.source }, cost: parsed, removed: false });
}
