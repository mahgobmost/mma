// تصدير الأوردرات = كل الصفوف المطابقة للفلتر، مش الصفحة المعروضة.
//
// العيب المقيس: جدول «1-16 من 16»، والملف 17 سطر (هيدر + 16). العدد طابق بالحظ لأن كل الأوردرات كانت
// في صفحة واحدة — على أي متجر أكبر، الملف بيطلع ناقص والشاشة بتقول «الملف اتنزّل» بصيغة تامة.
//
// القراية من **نفس الدالة** اللي الجدول بيقرا بيها (`orders_page`): لو الفلترة اتكتبت هنا تاني، الملف
// والشاشة هيختلفوا يوم ما القاعدة تتغير. والملف بيتولّد وهو بيتبعت، ولو قراية صفحة فشلت بيقفل بسطر
// بيقول إنه مقطوع — ملف ناقص بيسكت أسوأ من ملف بيقول إنه ناقص.
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { callerOf } from "@/lib/api/workspace-guard";
import { csvStream, type CsvCell } from "@/app/api/reports/csv-export";
import { salesCsvCell as csvCell } from "@/lib/reports/sales-csv";
import { channelLabel, orderStateOf, paymentStateOf, paymentStateWithRefunds } from "@/lib/orders/parity";
import { parseDayInput } from "@/lib/orders/dayInput";
import { roundMoney } from "@/lib/money/round";
import { sheetDate } from "@/lib/orders/sheet";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

/** أكبر قراية للصفحة الواحدة: الملف بيتولّد وهو بيتبعت، فالصفحة الكبيرة بتقلل اللفات. */
const PAGE = 5000;

/** نفس أعمدة ملف الأوردر اللي الشاشة كانت بتعمله — بالترتيب نفسه. */
const HEADER = ["رقم الأوردر", "العميل", "الموبايل", "العنوان", "المحافظة", "الإجمالي", "العملة", "المحصّل", "المردود", "الصافي", "حالة الدفع", "حالة الطلب", "القناة", "التاريخ"];

type OrderRow = {
  id: string;
  order_no: number | null;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  status: string;
  payment_status: string | null;
  total: number | null;
  created_at: string;
  channel?: string | null;
  currency?: string | null;
  cod_collected?: number | null;
};

type RowWithRefund = OrderRow & { refunded?: number | null };

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "not_configured", "قاعدة البيانات مش متظبطة في البيئة.");

  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const asked = String(url.searchParams.get("workspace") ?? request.headers.get("x-workspace-id") ?? "").trim();
  const memberships = guard.caller.workspaceIds ?? [];
  const workspaceId = asked || (memberships.length === 1 ? memberships[0] : "");
  if (!workspaceId) return fail(400, "workspace_required", "اختار المتجر الأول.");
  if (!memberships.includes(workspaceId)) {
    return fail(403, "workspace_forbidden", "الصفحة دي مش في مساحة عمل تابعة لحسابك.");
  }

  const token = (request.headers.get("authorization") ?? "").replace(/^bearer\s+/i, "").trim();
  const sb: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const tab = String(url.searchParams.get("tab") ?? "all");
  const archived = tab === "archived" || url.searchParams.get("archived") === "1";
  const filters = {
    p_tab: tab === "archived" ? "all" : tab,
    p_search: String(url.searchParams.get("q") ?? "").trim(),
    p_sort: String(url.searchParams.get("sort") ?? "desc") === "asc" ? "asc" : "desc",
    p_status: String(url.searchParams.get("status") ?? "").trim() || null,
    p_payment: String(url.searchParams.get("payment") ?? "").trim() || null,
    p_from: parseDayInput(String(url.searchParams.get("from") ?? "").trim()),
    p_to: parseDayInput(String(url.searchParams.get("to") ?? "").trim()),
    ...(archived ? { p_archived: true } : {}),
    p_workspace_id: workspaceId,
  };

  // العدد من نفس الدالة: `total` بتاع `orders_page` هو «كام أوردر مطابق»، وده الرقم اللي الملف لازم يحتويه.
  const counted = await sb.rpc("orders_page", { ...filters, p_limit: 1, p_offset: 0 });
  if (counted.error) return fail(500, "count_failed", humanError(counted.error, "مقدرناش نعرف عدد الأوردرات — جرّب تاني."));
  // عدد الأوردرات المطابقة: غياب الرقم هنا معناه إن الدالة مارجّعتش عدّاد، مش «صفر أوردر».
  const countRow = (counted.data ?? {}) as { total?: number };
  const matched = typeof countRow.total === "number" ? countRow.total : 0;

  if (url.searchParams.get("count") === "1") {
    return NextResponse.json({ ok: true, total: matched, workspace: workspaceId });
  }
  if (matched === 0) return fail(400, "no_orders", "مفيش أوردرات مطابقة للفلتر ده — مفيش ملف يتنزّل.");

  // الترقيم بالإزاحة الفعلية اللي رجعت، مش برقم الصفحة: الدالة ممكن ترجّع أقل من المطلوب، وحساب
  // الإزاحة من رقم الصفحة بيقفز صفوف — وده اللي بيخلي الملف ناقص من غير ما حد يعرف.
  let offset = 0;
  const body = csvStream<RowWithRefund>({
    header: HEADER,
    pageSize: PAGE,
    fetchPage: async () => {
      const read = await sb.rpc("orders_page", { ...filters, p_limit: PAGE, p_offset: offset });
      if (read.error) return { rows: [], error: read.error.message };
      const page = (((read.data ?? {}) as { rows?: OrderRow[] }).rows ?? []) as OrderRow[];
      offset += page.length;
      if (!page.length) return { rows: [], error: null };
      // المردودات بتتقرا لنفس الصفحة، بنفس تعريف «مردود» اللي الشاشة بتستخدمه.
      const refunded = new Map<string, number | null>();
      const ids = page.map((row) => row.id);
      // المساحة في الاستعلام نفسه كمان: الأوردرات بتخص المتجر، والمرتجعات بتخصه بالتبعية — والقيد
      // بالمساحة هو اللي بيمنع مرتجع متجر تاني إنه يعدّل رقم في ملف المتجر ده.
      const readRefunds = await sb
        .from("store_returns")
        .select("order_id,amount,status")
        .eq("workspace_id", workspaceId)
        .eq("status", "refunded")
        .in("order_id", ids);
      if (!readRefunds.error) {
        for (const entry of (readRefunds.data ?? []) as Array<{ order_id: string | null; amount: number | string | null }>) {
          if (!entry.order_id) continue;
          const amount = entry.amount === null || entry.amount === undefined ? null : Number(entry.amount);
          if (amount === null || !Number.isFinite(amount)) {
            // مرتجع متسجّل «مردود» وبلا مبلغ: المبلغ **مجهول**، مش صفر. السقوط على صفر هنا بيخلّي
            // الصافي في ملف المحاسبة أعلى من الحقيقة، والفرق بيطلع كربح مش موجود.
            refunded.set(entry.order_id, null);
            continue;
          }
          const previous = refunded.get(entry.order_id);
          refunded.set(entry.order_id, previous === null ? null : roundMoney((previous ?? 0) + amount));
        }
      }
      // كل صف بياخد مردوده: صف مالوش مرتجع مسجّل مردوده **صفر حقيقة** (مفيش صف، مش مجهول). ومرتجع
      // مسجّل وبلا مبلغ مردوده **مجهول** (null)، والخانة بتطلع فاضية بدل صفر.
      return {
        rows: page.map((row) => {
          const found = refunded.get(row.id);
          return { ...row, refunded: found === undefined ? 0 : found };
        }),
        error: null,
      };
    },
    toCells: (row) => {
      const totalValue = row.total === null || row.total === undefined ? null : Number(row.total);
      // مردود الصف جايز يكون غايب (مرتجع مالوش مبلغ مسجّل): ساعتها الصافي **مجهول**، مش المبلغ كله.
      const refunded = typeof row.refunded === "number" ? row.refunded : null;
      const collected = row.cod_collected === null || row.cod_collected === undefined ? null : Number(row.cod_collected);
      const net = collected === null || refunded === null ? null : roundMoney(collected - refunded);
      // نفس حساب الشاشة (`paymentStateWithRefunds`): الملف والتقرير بيقولا نفس الكلام عن نفس الأوردر.
      const label = paymentStateWithRefunds(paymentStateOf(row.payment_status), {
        refunds: typeof refunded === "number" && refunded > 0 ? 1 : 0,
        refunded: refunded ?? 0,
        net,
      }).label;
      const cells: CsvCell[] = [
        row.order_no ?? "",
        row.name,
        row.phone,
        row.address,
        row.governorate,
        totalValue ?? "",
        row.currency ?? "EGP",
        collected ?? "",
        typeof refunded === "number" && refunded > 0 ? refunded : "",
        net ?? "",
        label,
        orderStateOf(row.status).label,
        channelLabel(row.channel),
        sheetDate(row.created_at),
      ];
      return cells;
    },
    cell: csvCell,
  });

  const day = sheetDate(new Date().toISOString()).slice(0, 10);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="orders-${day}.csv"`,
      "Cache-Control": "no-store",
      // العدد اللي الملف المفروض يحتويه: القارئ يقدر يتأكد بنفسه بدل ما يثق.
      "X-Total-Rows": String(matched),
    },
  });
}
