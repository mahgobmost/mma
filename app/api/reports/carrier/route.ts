// كشف شركة الشحن: كل أوردر متسلّم، والفلوس اللي الشركة مستحقة عليها، والصافي اللي المفروض يوصل للتاجر.
//
// الراوت بيقرا وبيجمّع، والحساب في `lib/reports/carrier.ts`. ثلاثة مصادر: الأوردرات المتسلّمة، أسعار
// الشحن لكل محافظة (`shipping_rates`)، وعمولة التحصيل (المسجّلة على الأوردر، أو إعداد المساحة).
//
// **القاعدة:** أي رقم مالوش مصدر مؤكد بيطلع «مش مقاس» بسببه، مش صفر. العمولة مش متظبطة → كل صف «مش
// مقاس» بسببها. محافظة ملهاش سعر → صفوفها «مش مقاس». والكشف بيقول كام صف اتشال وكام محافظة ناقصة،
// عشان الشاشة ما تطبعش رقم على جزء من الشغل وتدّعي إنه الكل.
import { humanError } from "@/lib/ui/error-text";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { callerOf } from "../../../../lib/api/workspace-guard";
import { resolveReportWorkspace } from "../../../../lib/api/report-workspace";
import { activeWorkspaceId } from "../../../../lib/workspaces/active";
import { carrierStatement, type CarrierOrder } from "@/lib/reports/carrier";
import type { FinanceSettings } from "@/lib/reports/profit";
import { COLLECTION_FEE_ALIAS, COLLECTION_FEE_COLUMN } from "@/lib/reports/order-columns";
import { SHOP_TIMEZONE, reportWindow } from "@/lib/reports/window";
import { isCollectedStatus } from "@/lib/cod/revenue";
import { normalizeStatus } from "@/lib/cod/lifecycle";

const PAGE = 1000;
const MAX_PAGES = 5;
const LINES_ON_SCREEN = 200;

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

type Row = {
  id: string;
  status: string;
  payment_status: string | null;
  governorate: string | null;
  total: number | null;
  cod_collected: number | null;
  cod_fee: number | null;
};

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  const url = new URL(request.url);
  // حدود الفترة بتوقيت المتجر، مش بتوقيت السيرفر (UTC على Workers).
  const window = reportWindow(url.searchParams.get("from"), url.searchParams.get("to"));
  if (!window.ok) return fail(400, window.code, window.message);

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked: url.searchParams.get("workspace"),
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return fail(resolved.status, resolved.code, resolved.message);
  const workspaceId = resolved.id;

  // العمولة على الجدول اسمها `fee`؛ `cod_fee` اسم الشاشة. طلب اسم مش موجود بيرجّع 400 للتقرير كله،
  // فبنجرّب العمود مرة واحدة ونكمل من غيره لو القاعدة لسه ماعدّلتهوش.
  const columns = `id,status,payment_status,governorate,total,cod_collected,${COLLECTION_FEE_ALIAS}:${COLLECTION_FEE_COLUMN},created_at`;
  const probe = await sb.from("landing_orders").select(columns).eq("workspace_id", workspaceId).limit(1);
  const orderColumns = probe.error ? "id,status,payment_status,governorate,total,cod_collected,created_at" : columns;
  const feeColumnReadable = !probe.error;

  const rows: Row[] = [];
  let capped = false;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const read = await sb
      .from("landing_orders")
      .select(orderColumns)
      .eq("workspace_id", workspaceId)
      .gte("created_at", window.from.toISOString())
      .lt("created_at", window.until.toISOString())
      .order("created_at", { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (read.error) return fail(400, "read_failed", humanError(read.error, "مقدرناش نقرا الأوردرات — جرّب تاني."));
    const batch = (read.data ?? []) as unknown as Row[];
    rows.push(...batch.map((row) => ({ ...row, cod_fee: feeColumnReadable ? row.cod_fee ?? null : null })));
    if (batch.length < PAGE) break;
    if (page === MAX_PAGES - 1) capped = true;
  }

  // الشحنات اللي الشركة شالتها: اللي وصلت **واللي رجعت**. الشحنة اللي رجعت راحت وجات، وأجرتها على
  // التاجر برضه، فاستبعادها بيسيب الكشف ناقص. الأوردر اللي لسه في الطريق أو اتلغى قبل الشحن مش هنا.
  const RETURNED = new Set(["returned", "shipment_returned", "return_requested", "returning"]);
  const parcels = rows.filter((row) => {
    const state = normalizeStatus(row.status);
    return isCollectedStatus(row.status) || (state !== null && RETURNED.has(state));
  });

  // أسعار الشحن لكل محافظة. القاعدة اللي ملهاش صف = «مش معروف»، مش صفر.
  const rates = new Map<string, number | null>();
  const rateRead = await sb.from("shipping_rates").select("governorate,price").eq("workspace_id", workspaceId).limit(500);
  for (const row of ((rateRead.data ?? []) as Array<{ governorate: string; price: number | null }>)) {
    rates.set(row.governorate, row.price === null ? null : Number(row.price));
  }

  // عمولة التحصيل من إعداد المساحة. الجدول نفسه ممكن يكون مش متطبّق بعد: ساعتها «مش متظبط»، مش صفر.
  const settingsRead = await sb
    .from("report_finance_settings")
    .select("cod_fee_percent,cod_fee_fixed")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  const settingsRow = (settingsRead.data ?? null) as { cod_fee_percent: number | null; cod_fee_fixed: number | null } | null;
  const settings: FinanceSettings = {
    cod_fee_percent: settingsRow?.cod_fee_percent === null || settingsRow?.cod_fee_percent === undefined ? null : Number(settingsRow.cod_fee_percent),
    cod_fee_fixed: settingsRow?.cod_fee_fixed === null || settingsRow?.cod_fee_fixed === undefined ? null : Number(settingsRow.cod_fee_fixed),
  };
  const settingsConfigured = !settingsRead.error && settingsRow !== null && (settings.cod_fee_percent !== null || settings.cod_fee_fixed !== null);

  const orders: CarrierOrder[] = parcels.map((row) => ({
    order_id: row.id,
    status: normalizeStatus(row.status) ?? row.status,
    governorate: row.governorate,
    // **تعريف مختلف عن «اتحصّل» في باقي الشاشات، ومقصود:** ده كشف شركة شحن، والرقم اللي بيهم هو الكاش
    // اللي الشركة بتقول إنها حصّلته — `cod_collected` المسجّل على الأوردر. مفيش مسجّل = `null` (مش صفر،
    // ومش إجمالي الأوردر: الإجمالي مش كاش في إيد الشركة).
    collected: typeof row.cod_collected === "number" && Number.isFinite(row.cod_collected) ? Number(row.cod_collected) : null,
    recordedFee: row.cod_fee ?? null,
  }));

  const statement = carrierStatement(orders, rates, settings);

  return NextResponse.json({
    ok: true,
    from: window.fromDay,
    to: window.toDay,
    workspace: workspaceId,
    capped,
    scanned: rows.length,
    parcels: parcels.length,
    window: { timezone: SHOP_TIMEZONE, from: window.fromDay, to: window.toDay, start: window.from.toISOString(), end: window.until.toISOString(), endIsExclusive: true },
    settings: {
      ...settings,
      configured: settingsConfigured,
      error: settingsRead.error ? settingsRead.error.message : null,
    },
    rates: {
      count: rates.size,
      /** محافظات في الكشف وملها سعر — قايمة شغل، مش صفوف بتتحسب صفر. */
      missing: statement.totals.governoratesWithoutRate,
    },
    totals: statement.totals,
    lines: statement.lines.slice(0, LINES_ON_SCREEN),
    linesShown: Math.min(statement.lines.length, LINES_ON_SCREEN),
  });
}
