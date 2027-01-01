"use client";
// The orders desk, laid out the way the reference platform lays it out: one strip of tabs across the
// eleven states an order can be in, the five payment states and the two risk bands; then one table
// with the same nine columns in the same order; then the bulk bar that only appears once a row is
// ticked. The owner asked for this screen to match that one 100%, so the column order, the tab
// order, the labels and the measurements are taken from it rather than re-designed.
//
// Every number on the row is the row's own. A field the order never recorded prints «مش متسجل» —
// never a zero dressed as data. The paging, the tab filter and the search run in the database
// (`orders_page`), so the total in the pager is the real total and not the length of what loaded.
import { changeReport, changedFrom } from "@/lib/ui/change-report";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Button, EmptyState, PageHeader } from "@/components/ui/kit";
import { Confirm } from "@/components/ui/confirm";
import { badgesOf } from "@/lib/orders/blocklist";
import { channelLabel } from "@/lib/orders/parity";
import { formatDayInput, parseDayInput } from "@/lib/orders/dayInput";
import { roundMoney } from "@/lib/money/round";
import { sheetDate } from "@/lib/orders/sheet";
import {

  NOT_RECORDED,
  PAYMENT_STATES,
  TABS,
  amountCell,
  orderStateOf,
  paymentStateOf,
  paymentStateWithRefunds,
  stampParts,
  type Risk,
} from "@/lib/orders/parity";
import { sentence } from "@/lib/ui/messages";
import { ordersCount } from "@/lib/text/arabic-count";
import { nextStatuses } from "@/lib/cod/lifecycle";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { CHECKING, useTeamRole } from "@/lib/auth/role";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { supabase } from "@/lib/supabase";

// Cleanup switch: the screen hides this, the code and the copy stay. Flip to true to bring it back.
const SHOW_PAGE_NOTE = false;

type OrderRow = {
  id: string;
  order_no: number | null;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  status: string;
  payment_status: string | null;
  total: number | null;
  created_at: string;
  viewed_at: string | null;
  /** The store the order was placed from, copied onto the row at order time (migration 0098). */
  source?: string | null;
  spam_at?: string | null;
  /** Which door the order came through — the sheet says it in words, so the file answers it too. */
  channel?: string | null;
  blocked?: boolean | null;
  risk?: string | null;
  /** عملة الأوردر (`0313`). الأوردر بلا عملة هو EGP — القاعدة بترفض خلط العملات في أوردر واحد. */
  currency?: string | null;
  /** اللي اتحصّل فعلًا (`cod_collected`) — `orders_page` بيرجّعه. فاضي = مش مسجّل، مش صفر. */
  cod_collected?: number | null;
};

const PAGE_SIZE = 25;

// The eleven order states the bulk menu offers, in the strip's own order.
// What the tab row shows before anything is folded away.
// «المؤرشف» كان جوه قايمة «المزيد»: الأرشفة بتشيل الأوردر من الشغل اليومي ومحدش بيلاقي طريق يرجّعه،
// فالأرشفة عمليًا بتبقى مسح. التاب بقى جنب التابات الأساسية.
const PRIMARY_TABS = TABS.filter((item) => ["all", "status:new", "status:confirmed", "status:shipped", "status:delivered", "archived"].includes(item.id));
const RISK_TABS = TABS.filter((item) => item.kind === "risk");
const REST_TABS = TABS.filter((item) => !PRIMARY_TABS.includes(item) && item.kind !== "risk");

const MOVE_TARGETS = TABS.filter((tab) => tab.kind === "status").map((tab) => ({
  key: tab.id.split(":")[1] ?? "",
  label: tab.label,
}));

/**
 * الانتقالات اللي السيرفر هيقبلها من الحالة اللي الأوردر واقف فيها — من **نفس** القاعدة
 * (`nextStatuses` في `lib/cod/lifecycle`)، مش من قايمة تانية في الواجهة.
 *
 * الديالوج كان بيعرض كل الحالات، والدوس على واحدة مش مسموحة بيرجع 409 من السيرفر — والتاجر يشوف
 * الديالوج بيتقفل ومفيش حاجة حصلت. اللي بيحصل كده بيتعلم إن الدوس مش بيجيب نتيجة، فيبطل يدوس.
 */
function movesFrom(statuses: string[]): { key: string; label: string }[] {
  if (!statuses.length) return [];
  const allowed = statuses.map((status) => new Set(nextStatuses(status)));
  return MOVE_TARGETS.filter((target) => allowed.every((set) => set.has(target.key as never)));
}

function riskOfRow(row: OrderRow): Risk {
  const level = row.risk ?? "new";
  if (level === "low") return { level: "low", label: "مرتفعة", tone: "#0ABB45" };
  if (level === "moderate") return { level: "moderate", label: "متوسطة", tone: "#F5A700" };
  if (level === "high") return { level: "high", label: "منخفضة", tone: "#BD1F13" };
  return { level: "new", label: "مفيش طلبات سابقة", tone: "#98A2B3" };
}

function initial(name: string): string {
  const clean = (name ?? "").trim();
  return clean.charAt(0) || "؟";
}

function OrdersDesk() {
  const [rows, setRows] = useState<OrderRow[]>([]);
  // `null` = مفيش عدّ: الشاشة في حالة خطأ أو في أول تحميل. الصفر عدّ حقيقي، والاتنين مش حاجة واحدة.
  const [total, setTotal] = useState<number | null>(null);
  /** عدد الأوردرات المؤرشفة في نفس المتجر — بيتقال جنب العدّاد عشان «15 من 15» مايبقاش قص صامت. */
  const [archivedTotal, setArchivedTotal] = useState<number | null>(null);
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(0);
  // Newest first is what the desk opens on; the date column flips it, the way the reference's does.
  const [sort, setSort] = useState<"desc" | "asc">("desc");
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<"status" | "filter" | "risk" | "more" | null>(null);
  // The panel's own draft, applied only when «طبّق» is pressed: a filter that applied on every keystroke
  // in a date field would fire a request per digit typed.
  const [draft, setDraft] = useState({ status: "", payment: "", from: "", to: "" });
  const [filters, setFilters] = useState({ status: "", payment: "", from: "", to: "" });
  const [badDays, setBadDays] = useState<{ message: string; field: "" | "from" | "to" | "both" }>({ message: "", field: "" });
  const [note, setNote] = useState("");
  // التصدير كان بينزّل الملف وبيسكت: سطر صغير رمادي في آخر الشريط مش تأكيد. الحالة دي بتخلي الشاشة
  // تقول إن الملف نزل، وبكام سطر، وبأي اسم — والزرار نفسه بيقول إنه بيجهّز.
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<{ rows: number; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  // الدور: مشاهد بيشوف الأزرار ويدوسها، والسيرفر بيرفض الكتابة بصفر صفوف. الشاشة تسأل نفس السؤال قبل الرسم.
  // نفس المساحة اللي الشاشة بتقرا بيها — مش الكوكي على طول: الكوكي ممكن تكون فاضية، وساعتها الشاشة
  // كانت بتقول «مفيش عضوية على المتجر ده» لصاحب المتجر وهو مالكه.
  const [roleWorkspace, setRoleWorkspace] = useState<string | null>(null);
  // False until the workspace is known. The list must not be read before it: `orders_page` without a
  // workspace answers with every order the policies let this person see, which on an account in two shops
  // is both shops' orders in one table.
  const [wsReady, setWsReady] = useState(false);
  useEffect(() => {
    void (async () => {
      const { id } = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
      setRoleWorkspace(id);
      setWsReady(true);
    })();
  }, []);
  const { canEdit, loading: roleLoading, message: roleWhy, status: roleStatus } = useTeamRole(roleWorkspace);
  // What came back per order on this page. The desk saw «تم الدفع» on a row whose money had returned:
  // the payment column answers «what was collected», and the refund is a different fact that has to be
  // said on the row, not only inside the order.
  const [refundedByOrder, setRefundedByOrder] = useState<Map<string, number>>(new Map());
  const [bulkOpen, setBulkOpen] = useState(false);
  // على الديسكتوب البانل مفتوح دايمًا، والزرار بيقفله ويفتحه — زرار بيبان لازم يعمل حاجة. (على الموبايل
  // الزرار بيظهر البانل بدل ما يخفيه، والنفس الاسم `bulkOpen` بيتقرا في الـCSS تحت الميديا كويري.)
  const [bulkCollapsed, setBulkCollapsed] = useState(false);
  // False until the URL has been read into state: writing the URL before that would clear it.
  const [urlRead, setUrlRead] = useState(false);

  // Every load carries a number, and only the newest one is allowed to write. The screen loads twice on
  // open — once for the filters in the link and once before them were read — and when the older answer
  // landed last the table showed the unfiltered list under a tab that said it was filtered.
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    // مفيش مساحة → مفيش قراية: الدالة من غير `p_workspace_id` بترجّع أوردرات كل المتاجر اللي السياسة
    // بتسمح بيها، وده اللي كان بيخلط متجرين في قايمة واحدة لحساب عضو في اتنين.
    if (!wsReady) return;
    const mine = ++loadSeq.current;
    setLoading(true);
    try {
      if (!roleWorkspace) {
        setError("مفيش مساحة عمل مرتبطة بحسابك — اتأكد من العضوية وارجع.");
        setRows([]);
        setTotal(null);
        return;
      }
      const { supabase } = await import("@/lib/supabase");
      const { data, error: readError } = await supabase().rpc("orders_page", {
        // «المؤرشف» مش تاب في القاعدة: التاب في القاعدة بيصفّي بالحالة، و`archived` مش حالة —
        // فبعتُه كان بيرجّع صفر صفوف على حساب عنده مؤرشفين. المؤرشف بيتحدد بالبارامتر `p_archived`،
        // والتاب بيروح `all` عشان صفّاية الحالة ماتقتلش النتيجة.
        p_tab: tab === "archived" ? "all" : tab,
        p_search: search.trim(),
        p_limit: PAGE_SIZE,
        p_offset: page * PAGE_SIZE,
        p_sort: sort,
        p_status: filters.status || null,
        p_payment: filters.payment || null,
        p_from: parseDayInput(filters.from),
        p_to: parseDayInput(filters.to),
        // المؤرشف مش «تاب فاضي»: نفس الدالة، بنفس المساحة، وشرط `archived_at is not null`.
        //
        // البارامتر بيتبعت **بس** على تاب المؤرشف: الميغريشن (`0198`) بيوصل بقاعدة البيانات في وقت
        // غير وقت النشرة، والدالة اللي لسه ماتحدّثتش بترفض أي بارامتر مش عارفه — ولو بعتناه دايمًا
        // كانت القايمة كلها هتقع لحد ما الميغريشن يوصل. الباقي بيسأل بالافتراضي (`false`).
        ...(tab === "archived" ? { p_archived: true } : {}),
        // المساحة بالاسم: من غيرها الدالة بترجّع كل اللي السياسة بتسمح بيه، مش المتجر المفتوح.
        p_workspace_id: roleWorkspace,
      });
      if (readError) {
        // سبب القراءة بيتقال زي ما هو، ومعاه رمز الخطأ: «النت قطع والطلب مامشى» كانت بتتبعت لأي فشل،
        // فالتاجر بيدور في الشبكة والسبب في الدالة (`orders_page`) أو في الصلاحية.
        const code = (readError as { code?: string }).code;
        const detail = String(readError.message ?? "").trim();
        setError(`${humanError(readError)}${code ? ` (${code})` : ""}${detail ? ` — ${detail}` : ""}`);
        setRows([]);
        setTotal(null);
        return;
      }
      if (mine !== loadSeq.current) return;
      const body = (data ?? {}) as { total?: number; rows?: OrderRow[] };
      // الأرشيف مش ضايع: تاب «المؤرشف» بيقراه، والعدّاد هنا بيقول كام واحد فيه. من غير الرقم ده، تاجر
      // شايف «15 من 15» وعنده 64 أوردر بيفتكر إن النظام ضيّع 49.
      if (tab !== "archived") {
        const archivedRead = await supabase().rpc("orders_page", { p_tab: "all", p_search: "", p_limit: 1, p_offset: 0, p_sort: sort, p_archived: true, p_workspace_id: roleWorkspace });
        const archivedTotal = archivedRead.error ? null : ((archivedRead.data ?? {}) as { total?: number }).total;
        setArchivedTotal(typeof archivedTotal === "number" ? archivedTotal : null);
      } else {
        setArchivedTotal(null);
      }
      setError("");
      const pageRows = body.rows ?? [];
      setRows(pageRows);
      setTotal(typeof body.total === "number" ? body.total : null);
      if (pageRows.length) {
        const readRefunds = await supabase().from("store_returns").select("order_id,amount,status").eq("status", "refunded").in("order_id", pageRows.map((row) => row.id));
        const map = new Map<string, number>();
        if (!readRefunds.error) {
          for (const entry of (readRefunds.data ?? []) as Array<{ order_id: string | null; amount: number | string | null }>) {
            if (!entry.order_id) continue;
            const amount = entry.amount === null || entry.amount === undefined ? 0 : Number(entry.amount);
            if (!Number.isFinite(amount)) continue;
            map.set(entry.order_id, roundMoney((map.get(entry.order_id) ?? 0) + amount));
          }
        }
        setRefundedByOrder(map);
      } else {
        setRefundedByOrder(new Map());
      }
    } catch (caught) {
      if (mine === loadSeq.current) setError(humanError(caught));
    } finally {
      if (mine === loadSeq.current) setLoading(false);
    }
  }, [tab, search, page, sort, filters, roleWorkspace, wsReady]);

  // The link is read before the first read of the list. Loading first and correcting after is two
  // requests where one will do, and the older one can land last — the table then shows every order under
  // a tab that says «تحت المراجعة».
  useEffect(() => {
    if (!urlRead) return;
    void load();
  }, [load, urlRead]);

  // The desk's view is a link: «الأوردرات اللي اتعملت من 1 يناير ولسه متأكدة» is something a merchant
  // sends to whoever follows up. The URL is read once on open, then kept in step as the desk filters —
  // `replaceState` rather than a router push, so filtering does not fill the back button with keystrokes.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const q = p.get("q");
    if (q) {
      setSearch(q);
      setSearchDraft(q);
    }
    const t = p.get("tab");
    if (t) setTab(t);
    if (p.get("sort") === "asc") setSort("asc");
    const nextFilters = { status: p.get("status") ?? "", payment: p.get("payment") ?? "", from: p.get("from") ?? "", to: p.get("to") ?? "" };
    if (nextFilters.status || nextFilters.payment || nextFilters.from || nextFilters.to) {
      setFilters(nextFilters);
      setDraft(nextFilters);
    }
    const at = Number(p.get("page"));
    if (Number.isFinite(at) && at > 0) setPage(Math.floor(at));
    setUrlRead(true);
  }, []);

  useEffect(() => {
    if (!urlRead) return;
    const p = new URLSearchParams();
    if (tab !== "all") p.set("tab", tab);
    if (search.trim()) p.set("q", search.trim());
    if (sort !== "desc") p.set("sort", sort);
    if (filters.status) p.set("status", filters.status);
    if (filters.payment) p.set("payment", filters.payment);
    if (filters.from) p.set("from", filters.from);
    if (filters.to) p.set("to", filters.to);
    if (page > 0) p.set("page", String(page));
    const next = p.toString();
    window.history.replaceState(null, "", next ? `/orders/?${next}` : "/orders/");
  }, [tab, search, sort, filters, page, urlRead]);

  // A desk taking a phone call types a number and expects the list to move. Waiting for Enter lost
  // those keystrokes: nothing happened, so the search looked broken. Now the box filters as it is
  // typed, a third of a second after the last key, and an empty box is the full list again.
  useEffect(() => {
    const typed = searchDraft.trim();
    const timer = setTimeout(() => {
      setSearch(typed);
      setPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchDraft]);

  // A row that leaves the page cannot stay ticked: the bulk bar acts on what is on screen.
  useEffect(() => {
    setPicked(new Set());
  }, [tab, page, search, sort, filters]);

  const pages = total === null ? 1 : Math.max(1, Math.ceil(total / PAGE_SIZE));
  const firstShown = total === null || total === 0 ? 0 : page * PAGE_SIZE + 1;
  const lastShown = total === null ? 0 : Math.min(total, (page + 1) * PAGE_SIZE);
  const allPicked = rows.length > 0 && rows.every((row) => picked.has(row.id));
  /* A column every row on this page leaves empty says nothing, so it goes: the desk gets a quieter
     table instead of two columns of the same word. */
  const showPay = rows.some((row) => Boolean(row.payment_status));
  // The country came from the order's IP, and the IP column is being taken away from `authenticated`: a
  // screen that still asks for it fails the whole read. The column is gone from the table with it.
  const showCountry = false;
  /* The store column answers «الطلب ده جاي من أنهي متجر» — a question only a merchant with more than one
     shop is asking. With a single shop every row repeated the same slug, so the column earns its width
     only when the orders on the page name more than one source. */
  const sources = new Set(rows.map((row) => row.source).filter(Boolean));
  const showSource = sources.size > 1;
  const tableMin = 1240 - (showPay ? 0 : 124) - (showCountry ? 0 : 78) - (showSource ? 0 : 130);

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setPicked((current) => {
      if (rows.every((row) => current.has(row.id))) return new Set();
      return new Set(rows.map((row) => row.id));
    });
  }

  async function token(): Promise<string> {
    const { supabase } = await import("@/lib/supabase");
    const { data } = await supabase().auth.getSession();
    return data.session?.access_token ?? "";
  }

  // The orders as a file for Google Sheets. It is the same list the screen shows, read with the same
  // session, so what lands in the sheet is what the merchant is looking at.
  async function downloadSheet() {
    setBusy(true);
    try {
      const t = await token();
      if (!t) throw new Error("لازم تسجل دخول الأول.");
      const params = new URLSearchParams({ tab, search: search.trim() });
      if (filters.status) params.set("status", filters.status);
      if (filters.payment) params.set("payment", filters.payment);
      const from = parseDayInput(filters.from);
      const to = parseDayInput(filters.to);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const res = await fetch(`/api/orders/sheet?${params.toString()}`, { headers: { authorization: `Bearer ${t}` } });
      if (!res.ok) {
        const out = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(out.message || "التصدير فشل");
      }
      const blob = await res.blob();
      const count = res.headers.get("x-orders-in-file") ?? "";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "orders.tsv";
      link.click();
      URL.revokeObjectURL(url);
      setNote(`اتنزّل ملف فيه ${count} أوردر — افتحيه بـGoogle Sheets.`);
    } catch (error) {
      setNote(`التصدير فشل — ${humanError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  // One order at a time, each one refused by the route by name: a bulk move that half-worked must be
  // able to say which orders moved and why the rest did not.
  async function moveSelected(next: string) {
    if (picked.size === 0) return;
    setBusy(true);
    setMenu(null);
    let moved = 0;
    const refused: string[] = [];
    try {
      const bearer = await token();
      for (const id of picked) {
        const res = await fetch("/api/orders/status", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
          body: JSON.stringify({ orderId: id, status: next }),
        });
        const json = (await res.json()) as { ok?: boolean; message?: string; code?: string; to?: string; paymentStatus?: string | null };
        if (json.ok) {
          moved += 1;
          // الصف بيتغيّر في القاعدة، والتاجر بيشوفه بعد ما `load()` تخلص — وده كان ٨ ثواني من «جديد»
          // بعد الدوس، فبيدوس تاني وتالت. الحالة بتتكتب في الصف اللي على الشاشة من رد الراوت نفسه
          // (`to`)، والقراية الكاملة بعدها بتأكّد.
          setRows((current) =>
            current.map((row) =>
              row.id === id
                ? {
                    ...row,
                    status: json.to ?? next,
                    payment_status: json.paymentStatus === undefined ? row.payment_status : json.paymentStatus,
                  }
                : row,
            ),
          );
        }
        // رسالة الراوت ممكن تكون كلام القاعدة الإنجليزي. اللي بيتكتب في الملاحظة جملة عربية،
        // والنص الخام بيروح للوج — قايمة رفض بالإنجليزي جنب أوردرات اتنقلت مش بتقول للتاجر حاجة.
        // الرفض بيطلع للمستخدم بنص السيرفر العربي، والرسالة اللي مش عربي بتروح للوج وبيتعرض بدالها
        // جملة عربية — ده اللي `sentence` بتعمله، ومابتسرجّعش فاضي أبدًا.
        else refused.push(sentence(json.code, json.message));
      }
      const label = MOVE_TARGETS.find((target) => target.key === next)?.label ?? next;
      // صفر أوردر اتنقل مش «تم»: الجملة من `changeReport`، وبتقول صفر صريح لو مفيش حاجة اتحركت.
      setNote(
        moved === 0
          ? changeReport({ changed: false, what: `${picked.size} أوردر لـ«${label}»` })
          : refused.length === 0
            ? `اتنقل ${moved} أوردر لـ«${label}».`
            : `اتنقل ${moved}، و${refused.length} اترفضوا: ${[...new Set(refused)].join(" · ")}`,
      );
      setPicked(new Set());
      await load();
    } catch (thrown) {
      // The menu closes on press. Without this the merchant sees the menu close and nothing else, and the
      // orders stay where they were — a move that failed and a move that worked look the same.
      setNote(`النقل مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  }

  /**
   * أرشفة بدل حذف. الأوردر اللي عليه حركة مخزن أو مرتجع أو تحصيل القيد بيرفض حذفه، والحذف
   * الجماعي كان بيرجّع رسالة قاعدة بيانات إنجليزي وسط الصفحة. الأرشفة بتشيلهم من الشغل اليومي
   * وبتسيب التاريخ — وهو ده اللي المستخدم كان بيقصده أصلًا لما دوس «حذف».
   */
  async function archiveSelected() {
    if (picked.size === 0) return;
    // Asked for in the app's own dialog: a browser popup is unstyled, and some phone browsers suppress it
    // so the press does nothing at all.
    setConfirmArchive(true);
  }

  async function archiveNow() {
    if (picked.size === 0) return;
    setBusy(true);
    try {
      const { supabase } = await import("@/lib/supabase");
      const ids = [...picked];
      const { data: archivedRows, error: archiveError } = await supabase()
        .from("landing_orders")
        .update({ archived_at: new Date().toISOString() })
        .in("id", ids)
        // Read back: a refused update answers with no error and no row, and the desk would be told
        // "archived" for orders still sitting in the queue.
        .select("id");
      const archived = ((archivedRows ?? []) as unknown[]).length;
      setNote(
        archiveError
          ? `الأرشفة مامشيتش — ${humanWriteError(archiveError, "جرّب تاني.")}`
          : archived === ids.length
            ? `اتأرشف ${archived} أوردر — التاريخ محفوظ.`
            : `اتأرشف ${archived} من ${ids.length} أوردر — الباقي مش من حقك تعدّله.`,
      );
      setPicked(new Set());
      await load();
    } catch (thrown) {
      // A cut network throws before the route answers, and a bulk archive that says nothing reads as done.
      setNote(`الأرشفة مامشيتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  }

  function printSelected() {
    if (picked.size === 0) return;
    setNote(`الطباعة جاهزة لـ${picked.size} أوردر — اضغط طباعة في نافذة المتصفح.`);
    window.print();
  }

  async function exportCsv() {
    if (rows.length === 0) return;
    setExporting(true);
    setExported(null);
    try {
      await buildCsvFile();
    } catch (thrown) {
      // The button sits in the bulk bar; a cut network used to end the press with no file and no word.
      setNote(`التصدير مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setExporting(false);
    }
  }

  async function buildCsvFile() {
    const { supabase } = await import("@/lib/supabase");
    // What came back, per order. The file used to carry the payment state alone, so an order with a
    // refunded return still read «تم الدفع»: a merchant taking it to their accountant counted 798 collected
    // where 399 came in. The dashboard already nets refunds off — the export has to answer the same way.
    const refunds = new Map<string, number>();
    const read = await supabase().from("store_returns").select("order_id,amount,status").eq("status", "refunded").in("order_id", rows.map((row) => row.id));
    if (!read.error) {
      for (const entry of (read.data ?? []) as Array<{ order_id: string | null; amount: number | string | null }>) {
        if (!entry.order_id) continue;
        const amount = entry.amount === null || entry.amount === undefined ? 0 : Number(entry.amount);
        if (!Number.isFinite(amount)) continue;
        refunds.set(entry.order_id, roundMoney((refunds.get(entry.order_id) ?? 0) + amount));
      }
    }
    // «الدولة» was a column with no value in it: the shop sells to one country and the IP is not a fact
    // about the customer. An empty column reads as missing data, so it is gone and the two money columns
    // that were missing take its place.
    // عمود العملة: الرقم في الملف كان بيطلع خام (`1064.97`) ومفيش حاجة تقول عملة إيه — ملف بيروح
    // لمحاسب بيبقى ناقص. نفس عمود الأوردر في `0313`، وEGP لما الصف مش حامل عملة.
    // «المحصّل» بين الإجمالي والمردود: صافي إيه لو مش عارف دخل كام؟ واللي مش مسجّل بيفضل فاضي، مش صفر.
    const header = ["رقم الأوردر", "العميل", "الموبايل", "العنوان", "المحافظة", "الإجمالي", "العملة", "المحصّل", "المردود", "الصافي", "حالة الدفع", "حالة الطلب", "القناة", "التاريخ"];
    const body = rows.map((row) => {
      const total = row.total === null || row.total === undefined ? null : Number(row.total);
      const refunded = refunds.get(row.id) ?? 0;
      // «المحصّل» رقم لوحده، و«الصافي» = محصّل − مردود — نفس تعريف التقرير (`0324`) والمرتجعات،
      // مش إجمالي − مردود. الإجمالي قيمة طلبات، مش فلوس دخلت.
      const collected = row.cod_collected === null || row.cod_collected === undefined ? null : Number(row.cod_collected);
      const net = collected === null ? null : roundMoney(collected - refunded);
      // One calculation for the money line, the same one the order's own page uses: the export used to keep
      // its own copy of the rule as string literals, so the file and the screen could disagree about the
      // same order.
      const label = paymentStateWithRefunds(paymentStateOf(row.payment_status), {
        refunds: refunded > 0 ? 1 : 0,
        refunded,
        net,
      }).label;
      return [
        row.order_no ?? "",
        row.name,
        row.phone,
        row.address,
        row.governorate,
        total ?? "",
        row.currency ?? "EGP",
        collected ?? "",
        refunded > 0 ? refunded : "",
        net ?? "",
        label,
        orderStateOf(row.status).label,
        channelLabel(row.channel),
        sheetDate(row.created_at),
      ];
    });
    const csv = [header, ...body].map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `orders-${sheetDate(new Date().toISOString()).slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    // What the file holds, said before and after: the table shows a page, the file holds every match.
    setNote("");
    setExported({ rows: rows.length, name: `orders-${sheetDate(new Date().toISOString()).slice(0, 10)}.csv` });
  }

  const activeTab = useMemo(() => TABS.find((item) => item.id === tab) ?? TABS[0]!, [tab]);

  // الحالات اللي المختارين واقفين فيها — الانتقال المعروض هو اللي مسموح لكلهم مع بعض.
  const allowedMoves = useMemo(
    () => movesFrom(rows.filter((row) => picked.has(row.id)).map((row) => row.status)),
    [rows, picked],
  );
  const pickedRows = useMemo(() => rows.filter((row) => picked.has(row.id)), [rows, picked]);

  return (
    <div className="eo">
      <style>{EO_CSS}</style>

      <PageHeader
        title="الطلبات"
        description="كل طلب بحالته ومبلغه، والبحث والفلاتر بتفضل فوق الجدول."
        actions={
          <>
            <Button kind="secondary" size="sm" disabled={rows.length === 0 || exporting} loading={exporting} data-why={rows.length === 0 ? "مفيش أوردر في الفلتر ده عشان يتصدّر" : undefined} onClick={() => void exportCsv()}>
              <ExportIcon /> {exporting ? "بيجهّز الملف…" : "تصدير"}
            </Button>
            <Button size="sm" href="/orders/new" prefetch={false}>
                <PlusIcon /> إنشاء طلب
              </Button>
          </>
        }
      />

      {exported ? (
        <p role="status" style={{ margin: "0 8px 8px", padding: "8px 12px", borderRadius: 8, background: "#EDFAF2", color: "#0B6B34", fontSize: "var(--text-13)", fontWeight: 600 }}>
          {`الملف اتنزّل — ${exported.rows} أوردر · ${exported.name}`}
        </p>
      ) : null}

      <section className="eo-tabcard">
        {/* Eighteen tabs in one row is a wall: five that answer most days, the two risk bands behind
            one «المخاطر» button, and everything else behind «المزيد». Every one of them is the same
            tab underneath — this only decides what is on the surface. */}
        <div className="eo-tabs" role="tablist" aria-label="حالات الطلبات">
          {PRIMARY_TABS.map((item) => (
            <button
              key={item.id}
              role="tab"
              type="button"
              aria-selected={tab === item.id}
              className={`eo-tab${tab === item.id ? " is-on" : ""}`}
              onClick={() => {
                setTab(item.id);
                setPage(0);
                setMenu(null);
              }}
            >
              {item.label}
            </button>
          ))}

          <div className="eo-tabgroup">
            <button
              type="button"
              className={`eo-tab${RISK_TABS.some((item) => item.id === tab) ? " is-on" : ""}`}
              aria-haspopup="menu"
              aria-expanded={menu === "risk"}
              aria-controls="orders-risk-menu"
              onClick={() => setMenu(menu === "risk" ? null : "risk")}
            >
              المخاطر
              <span aria-hidden="true" style={{ marginInlineStart: 6, fontSize: 10 }}>▾</span>
            </button>
            {menu === "risk" && (
              <div id="orders-risk-menu" className="eo-pop" role="menu" aria-label="فلتر المخاطر">
                {RISK_TABS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className={`eo-pop-item${tab === item.id ? " is-on" : ""}`}
                    onClick={() => {
                      setTab(item.id);
                      setPage(0);
                      setMenu(null);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="eo-tabgroup">
            <button
              type="button"
              className={`eo-tab${REST_TABS.some((item) => item.id === tab) ? " is-on" : ""}`}
              aria-haspopup="menu"
              aria-expanded={menu === "more"}
              aria-controls="orders-more-menu"
              onClick={() => setMenu(menu === "more" ? null : "more")}
            >
              المزيد
              <span aria-hidden="true" style={{ marginInlineStart: 6, fontSize: 10 }}>▾</span>
            </button>
            {menu === "more" && (
              <div id="orders-more-menu" className="eo-pop eo-pop-wide" role="menu" aria-label="بقية الحالات">
                {REST_TABS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className={`eo-pop-item${tab === item.id ? " is-on" : ""}`}
                    onClick={() => {
                      setTab(item.id);
                      setPage(0);
                      setMenu(null);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {/* The reference puts a search icon in its own top bar and a «إضافة فلتر» button at this end of
            the row. The desk's most-reached field is search while a customer is on the phone, so the box
            stands here permanently, and the button keeps its reference job: a panel of filters that stack
            on top of the tab and the search. Each applied filter leaves a chip, so a short list can always
            be explained. */}
        <div className="eo-filter">
          <span className="eo-search">
            <SearchIcon />
            <input
              className="eo-search-input"
              value={searchDraft}
              placeholder="بحث: اسم · موبايل · عنوان · رقم أوردر"
              aria-label="بحث في الطلبات"
              onChange={(event) => setSearchDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setSearchDraft("");
                  setSearch("");
                  setPage(0);
                }
              }}
            />
            {(searchDraft || search) && (
              <button
                type="button"
                className="eo-search-clear"
                aria-label="امسح البحث"
                onClick={() => {
                  setSearchDraft("");
                  setSearch("");
                  setPage(0);
                }}
              >
                ✕
              </button>
            )}
          </span>

          <button type="button" className="eo-filter-btn" onClick={() => setMenu(menu === "filter" ? null : "filter")}>
            <PlusIcon /> إضافة فلتر
          </button>

          {menu === "filter" && (
            <div className="eo-pop eo-pop-filter" role="dialog" aria-label="فلتر الطلبات">
              <label className="eo-pop-label">
                حالة الطلب
                <select
                  className="eo-input"
                  value={draft.status}
                  onChange={(event) => setDraft({ ...draft, status: event.target.value })}
                >
                  <option value="">كل الحالات</option>
                  {MOVE_TARGETS.map((target) => (
                    <option key={target.key} value={target.key}>{target.label}</option>
                  ))}
                </select>
              </label>
              <label className="eo-pop-label">
                حالة الدفع
                <select
                  className="eo-input"
                  value={draft.payment}
                  onChange={(event) => setDraft({ ...draft, payment: event.target.value })}
                >
                  <option value="">كل حالات الدفع</option>
                  {PAYMENT_STATES.map((state) => (
                    <option key={state.key} value={state.key}>{state.label}</option>
                  ))}
                </select>
              </label>
              {/* A native date field prints its format from the browser's locale, so an Arabic page on an
                  English browser asked for mm/dd/yyyy. These two read يوم/شهر/سنة and only become an ISO day
                  when «طبّق» is pressed. */}
              <div className="eo-pop-dates">
                <label className="eo-pop-label">
                  من تاريخ
                  <input
                    className={badDays.field === "from" || badDays.field === "both" ? "eo-input eo-input-bad" : "eo-input"}
                    dir="ltr"
                    inputMode="numeric"
                    placeholder="يوم/شهر/سنة"
                    aria-invalid={badDays.field === "from" || badDays.field === "both"}
                    value={draft.from}
                    onChange={(event) => setDraft({ ...draft, from: event.target.value })}
                  />
                </label>
                <label className="eo-pop-label">
                  إلى تاريخ
                  <input
                    className={badDays.field === "to" || badDays.field === "both" ? "eo-input eo-input-bad" : "eo-input"}
                    dir="ltr"
                    inputMode="numeric"
                    placeholder="يوم/شهر/سنة"
                    aria-invalid={badDays.field === "to" || badDays.field === "both"}
                    value={draft.to}
                    onChange={(event) => setDraft({ ...draft, to: event.target.value })}
                  />
                </label>
              </div>
              {badDays.message && <p className="eo-pop-error">{badDays.message}</p>}
              <div className="eo-pop-actions">
                <button
                  type="button"
                  className="eo-btn eo-btn-dark"
                  onClick={() => {
                    const from = draft.from.trim() ? parseDayInput(draft.from) : null;
                    const to = draft.to.trim() ? parseDayInput(draft.to) : null;
                    const fromBad = Boolean(draft.from.trim()) && !from;
                    const toBad = Boolean(draft.to.trim()) && !to;
                    if (fromBad || toBad) {
                      setBadDays({
                        message:
                          fromBad && toBad
                            ? "التاريخين مش مقروءين، اكتبهم يوم/شهر/سنة زي 26/12/2026."
                            : "التاريخ مش مقروء، اكتبه يوم/شهر/سنة زي 26/12/2026.",
                        field: fromBad && toBad ? "both" : fromBad ? "from" : "to",
                      });
                      return;
                    }
                    setBadDays({ message: "", field: "" });
                    setFilters({
                      status: draft.status,
                      payment: draft.payment,
                      from: from ? formatDayInput(from) : "",
                      to: to ? formatDayInput(to) : "",
                    });
                    setPage(0);
                    setMenu(null);
                  }}
                >
                  طبّق
                </button>
                <button
                  type="button"
                  className="eo-btn eo-btn-ghost"
                  onClick={() => {
                    const empty = { status: "", payment: "", from: "", to: "" };
                    setDraft(empty);
                    setFilters(empty);
                    setBadDays({ message: "", field: "" });
                    setPage(0);
                    setMenu(null);
                  }}
                >
                  امسح الفلاتر
                </button>
              </div>
            </div>
          )}

          {search && (
            <button type="button" className="eo-chip-on" onClick={() => { setSearch(""); setSearchDraft(""); setPage(0); }}>
              «{search}» ✕
            </button>
          )}
          {filters.status && (
            <button
              type="button"
              className="eo-chip-on"
              onClick={() => { const next = { ...filters, status: "" }; setFilters(next); setDraft(next); setPage(0); }}
            >
              {orderStateOf(filters.status).label} ✕
            </button>
          )}
          {filters.payment && (
            <button
              type="button"
              className="eo-chip-on"
              onClick={() => { const next = { ...filters, payment: "" }; setFilters(next); setDraft(next); setPage(0); }}
            >
              {paymentStateOf(filters.payment).label} ✕
            </button>
          )}
          {(filters.from || filters.to) && (
            <button
              type="button"
              className="eo-chip-on"
              onClick={() => { const next = { ...filters, from: "", to: "" }; setFilters(next); setDraft(next); setPage(0); }}
            >
              {filters.from || "البداية"} ← {filters.to || "النهاية"} ✕
            </button>
          )}
        </div>
      </section>

      {/* فشل القراية مش «مفيش أوردرات». الشاشة كانت بتحط الجملة الحمرا فوق وتسيب الجدول فاضي،
          فالجدول يقول «مفيش طلبات في «الكل»» — والاتنين مش ممكن يكونوا صح. */}
      {error ? (
        <div role="alert" data-error-line style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", border: "1px solid #f0b4ae", background: "#fdf1f0", color: "#b42318", borderRadius: 10, padding: "10px 12px", fontSize: 13, fontWeight: 700 }}>
          <span>مقدرناش نقرا الأوردرات — {error}</span>
          <Button size="sm" kind="secondary" onClick={() => void load()}>جرّب تاني</Button>
        </div>
      ) : null}

      <section className="eo-card">
        {/* The bar is always there, the way the reference has it: at zero it says why every action is
            closed, so the desk knows what a selection would offer before it makes one. It was hidden for a
            while — «four disabled actions read as broken» — and the result was worse: «طباعة الطلبات
            المحددة» did not exist until something was picked, so a person who went looking for it pressed
            the row and got nothing at all, with no line saying what was missing. */}
        <div id="orders-bulk" className={`eo-bulk${picked.size > 0 ? " has-picks" : ""}${bulkOpen ? " is-open" : ""}${bulkCollapsed ? " is-collapsed" : ""}`}>
          {/* A phone gets one button, because five stacked buttons at zero selection ate a quarter of
              the screen before the first order. It opens the same actions; as soon as one order is
              picked the bar unfolds by itself. A desk keeps the reference's always-open bar. */}
          <button
            type="button"
            className="eo-bulk-toggle"
            aria-expanded={bulkOpen}
            aria-controls="orders-bulk"
            onClick={() => {
              setBulkOpen((value) => !value);
              setBulkCollapsed((value) => !value);
            }}
          >
            <CogIcon /> إجراءات جماعية
            {picked.size > 0 && <span className="eo-bulk-badge">{picked.size}</span>}
          </button>
          <span className="eo-bulk-count">العناصر المحددة: {picked.size}</span>
          {roleLoading || canEdit ? null : (
            <span className="eo-bulk-count" role="status">
              {/* «مشاهد» بتتقال بس لما الدور يبقى معروف. قبل كده الشاشة بتقول إنها بتتأكد — مش بتخمّن
                  دور لمالك لسه صلاحيته في السكة. */}
              {roleStatus === "ready" ? "دورك مشاهد — قراءة بس. الأزرار دي بتفتح لما المالك يديك دور محرر." : roleWhy ?? CHECKING}
            </span>
          )}
          {picked.size === 0 ? (
            <span className="eo-bulk-count" role="status">
              محددتش أوردر — علّم على الأوردر اللي عايز تشتغل عليه الأول، والأزرار دي بتفتح.
            </span>
          ) : null}
          <div className="eo-bulk-actions">
            <button
              type="button"
              className="eo-btn eo-btn-outline"
              disabled={busy || roleLoading || !canEdit || picked.size === 0}
              title={canEdit ? undefined : roleWhy ?? CHECKING}
              aria-haspopup="dialog"
              aria-expanded={menu === "status"}
              aria-controls="orders-bulk-status"
              onClick={() => setMenu(menu === "status" ? null : "status")}
            >
              <CogIcon /> تحديث حالة الطلب
            </button>
            <button type="button" className="eo-btn eo-btn-outline" disabled={busy || picked.size === 0} onClick={printSelected}>
              <PrintIcon /> طباعة الطلبات المحددة
            </button>
            <button type="button" className="eo-btn eo-btn-outline" disabled={busy} onClick={() => void downloadSheet()} title="ملف TSV بيفتح في Google Sheets وبيلزق خلاياه">
              <SendIcon /> تصدير الأوردرات إلى Google Sheets
            </button>
            <button type="button" className="eo-btn eo-btn-danger" disabled={busy || roleLoading || !canEdit || picked.size === 0} title={canEdit ? undefined : roleWhy ?? CHECKING} onClick={() => void archiveSelected()}>
              أرشفة
            </button>
          </div>
          {/* السبب في `title` لوحده مش بيبان على الموبايل ومش بيتشاف في أي فحص: الزرار مقفول ومحدش عارف ليه.
              السطر ده بيقول السبب نص ظاهر جنب الأزرار. */}
          {!roleLoading && !canEdit ? (
            <p role="status" style={{ margin: "6px 0 0", fontSize: "var(--text-12)", color: "var(--text-secondary)" }}>
              {roleWhy ?? "دورك في المساحة بيسمح بالعرض بس — الأرشفة وتغيير الحالة محتاجين صلاحية تعديل."}
            </p>
          ) : null}
          {menu === "status" && (
            <div id="orders-bulk-status" className="eo-pop eo-pop-status" role="dialog" aria-label="حالة جديدة">
              {allowedMoves.length === 0 ? (
                <div style={{ display: "grid", gap: 8, padding: "8px 10px" }}>
                  <p role="status" style={{ margin: 0, fontSize: "var(--text-12)", color: "var(--text-secondary)" }}>
                    مفيش انتقال مسموح من الحالة اللي الأوردر واقف فيها — دي حالة نهائية. لو الأوردر اتسلّم واتحصّل، مفيش شغل عليه.
                  </p>
                  {/* مخرج ظاهر: قايمة من غير أزرار = مودال مقفول على المستخدم. */}
                  <button type="button" className="eo-btn" onClick={() => setMenu(null)}>تمام</button>
                </div>
              ) : (
                allowedMoves.map((target) => (
                  <button key={target.key} type="button" role="menuitem" onClick={() => void moveSelected(target.key)}>
                    <span className="eo-dot" style={{ background: orderStateOf(target.key).tone }} />
                    {target.label}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* الرسالة بتتعلن، مش بتترسم وبس: الرفض اللي بيتقري زي النجاح هو رفض ضايع. */}
        {note && <p className="eo-note" role="alert" aria-live="assertive">{note}</p>}

        <div className="eo-tablewrap">
          <table className="eo-table" style={{ minWidth: `${tableMin}px` }}>
            <thead>
              <tr>
                <th className="eo-c-check">
                  <input type="checkbox" aria-label="اختيار الكل" checked={allPicked} onChange={toggleAll} />
                </th>
                <th className="eo-c-id">المعرف</th>
                <th className="eo-c-client">العميل</th>
                <th className="eo-c-addr">العنوان</th>
                <th className="eo-c-total">المبلغ الاجمالي</th>
                {showPay && <th className="eo-c-pay">حالة الدفع</th>}
                <th className="eo-c-status">حالة الطلب</th>

                {showSource && <th className="eo-c-src" style={{ width: 130 }}>المتجر</th>}
                <th className="eo-c-date">
                  <button
                    type="button"
                    className="eo-sort"
                    onClick={() => {
                      setSort(sort === "desc" ? "asc" : "desc");
                      setPage(0);
                    }}
                    aria-label={sort === "desc" ? "رتّب من الأقدم للأحدث" : "رتّب من الأحدث للأقدم"}
                  >
                    تاريخ الطلب <span aria-hidden>{sort === "desc" ? "↓" : "↑"}</span>
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={10 - (showPay ? 0 : 1) - (showCountry ? 0 : 1) - (showSource ? 0 : 1)} className="eo-empty">بيحمّل…</td>
                </tr>
              )}
              {!loading && rows.length === 0 && !error && (
                <tr>
                  <td colSpan={10 - (showPay ? 0 : 1) - (showCountry ? 0 : 1) - (showSource ? 0 : 1)} className="eo-empty">
                    {/* An empty table says what is missing and offers the way out of it, instead of one
                        grey sentence the reader has to interpret. */}
                    <EmptyState
                      art="orders"
                      // «مفيش طلبات» لمشاهد معناها كذب: مفيش طلبات **بيشوفها**. والرسالة اللي بتقول
                      // «مفيش» بتبعته يدوّر ويسأل ويظن إن حد مسح حاجة. اللي مالوش صلاحية بيقرا السبب.
                      title={
                        !roleLoading && !canEdit
                          ? "دورك «مشاهد»: مابيشوفش أوردرات العملاء"
                          : search
                            ? `مفيش نتايج لـ«${search}»`
                            : `مفيش طلبات في «${activeTab.label}»`
                      }
                      description={
                        !roleLoading && !canEdit
                          ? (roleWhy ?? "اطلب من مالك المساحة يرفع دورك لو محتاج تفتح الأوردرات.")
                          : search || filters.status || filters.payment || filters.from || filters.to
                            ? "جرّبي تشيلي البحث أو الفلتر، أو وسّعي الفترة."
                            : "أول طلب هيظهر هنا أول ما ييجي من المتجر."
                      }
                      action={
                        !roleLoading && !canEdit ? undefined : search || filters.status || filters.payment || filters.from || filters.to ? (
                          <Button
                            kind="secondary"
                            size="sm"
                            onClick={() => {
                              setSearchDraft("");
                              setSearch("");
                              setFilters({ status: "", payment: "", from: "", to: "" });
                              setDraft({ status: "", payment: "", from: "", to: "" });
                              setTab("all");
                              setPage(0);
                            }}
                          >
                            شيلي البحث والفلتر
                          </Button>
                        ) : (
                          <Button size="sm" href="/orders/new" prefetch={false}>إنشاء طلب</Button>
                        )
                      }
                    />
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((row) => {
                  const state = orderStateOf(row.status);
                  const pay = paymentStateOf(row.payment_status);
                  const cameBack = refundedByOrder.get(row.id) ?? 0;
                  const risk = riskOfRow(row);
                  const stamp = stampParts(row.created_at);
                  const fresh = !row.viewed_at;
                  return (
                    <tr key={row.id} className={picked.has(row.id) ? "is-picked" : undefined}>
                      <td className="eo-c-check">
                        <input type="checkbox" aria-label="اختيار صف" checked={picked.has(row.id)} onChange={() => toggle(row.id)} />
                      </td>
                      <td className="eo-c-id">
                        <Link href={`/orders/${row.id}/`} className="eo-id">
                          #{row.order_no ?? NOT_RECORDED}
                        </Link>
                        <span className={`eo-view ${fresh ? "is-new" : ""}`}>
                          <span className="eo-view-dot" />
                          {fresh ? "جديد" : "تمت المشاهدة"}
                        </span>
                        {badgesOf({ blocked: Boolean(row.blocked), spam: Boolean(row.spam_at) }).map((badge) => (
                          <span key={badge.key} className="eo-flag" style={{ background: badge.background, color: badge.tone }}>
                            {badge.label}
                          </span>
                        ))}
                      </td>
                      <td className="eo-c-client">
                        <span className="eo-avatar">{initial(row.name)}</span>
                        <span className="eo-client">
                          <span className="eo-id-m">#{row.order_no ?? NOT_RECORDED} ·</span>
                          <span className="eo-name" title={row.name}>{row.name}</span>
                          <span className="eo-phone" dir="ltr">{row.phone}</span>
                          <span className="eo-risk" aria-label={`نسبة التسليم للعميل: ${risk.label}`}>
                            <b style={{ color: risk.tone }}>{risk.label}</b>
                          </span>
                        </span>
                      </td>
                      <td className="eo-c-addr">
                        <span className="eo-addr" title={row.address}>{row.address}</span>
                      </td>
                      <td className="eo-c-total">{amountCell(row.total)}</td>
                      {showPay && (
                        <td className="eo-c-pay">
                          <span className="eo-pill" style={{ background: tint(pay.tone), color: pay.tone }}>
                            <ClockIcon /> {pay.label}
                          </span>
                          {/* A row that says «تم الدفع» while money went back is the lie this column used to
                              tell. The amount that returned is named on the row. */}
                          {cameBack > 0 ? (
                            <span className="eo-pill" style={{ marginInlineStart: 6, background: tint("#BD1F13"), color: "#BD1F13" }}>
                              مردود {amountCell(cameBack)}
                            </span>
                          ) : null}
                        </td>
                      )}
                      <td className="eo-c-status">
                        <span className="eo-pill" style={{ background: tint(state.tone), color: state.tone }}>
                          <ClockIcon /> {state.label}
                        </span>
                      </td>
                      {showSource && (
                        <td className="eo-c-src" title={row.source ?? undefined}>
                          {row.source ? row.source : <span className="eo-blank">—</span>}
                        </td>
                      )}
                      <td className="eo-c-date">
                        <span className="eo-date">{stamp.date}</span>
                        <span className="eo-time">{stamp.time}</span>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        <div className="eo-pager">
          <span className="eo-pager-text">
            الصفوف لكل صفحة: {PAGE_SIZE}
          </span>
          <span className="eo-pager-text" data-pager-count>
            {/* وأنا بقرا، «0-0 من 0» مش حالة — دي قراية لسه ماتعملتش. الشاشة بتقول «بيحمّل» لحد ما
                الرقم يوصل، بدل ما تقول للتاجر إن عنده صفر أوردر. */}
            {loading ? "بيحمّل…" : total === null ? "العدّ مش متاح" : `${firstShown}-${lastShown} من ${total}`}
            {!loading && tab !== "archived" && archivedTotal ? ` · ${archivedTotal.toLocaleString("en-US")} مؤرشف في تاب «المؤرشف»` : ""}
          </span>
          <div className="eo-pages">
            <button type="button" aria-label="الصفحة السابقة" title="الصفحة السابقة" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>‹</button>
            {pageWindow(page, pages).map((item, index) =>
              item === null ? (
                <span key={`gap-${index}`} className="eo-gap">…</span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={item === page ? "is-on" : ""}
                  onClick={() => setPage(item)}
                >
                  {item + 1}
                </button>
              ),
            )}
            <button type="button" aria-label="الصفحة التالية" title="الصفحة التالية" disabled={page >= pages - 1} onClick={() => setPage((value) => Math.min(pages - 1, value + 1))}>›</button>
          </div>
        </div>
      </section>

      {/* What the browser prints: only the ticked orders, one block each. Hidden on screen. */}
      <div className="eo-print">
        {pickedRows.map((row) => (
          <div key={row.id} className="eo-print-sheet">
            <h2>#{row.order_no ?? NOT_RECORDED}</h2>
            <p>{row.name} · <span dir="ltr">{row.phone}</span></p>
            <p>{row.governorate} — {row.address}</p>
            <p>{row.bundle ?? "—"} · {amountCell(row.total)}</p>
            <p>{orderStateOf(row.status).label} · {paymentStateOf(row.payment_status).label}</p>
          </div>
        ))}
      </div>

      {/* Asked for in the app's own dialog: a browser popup is unstyled, and some phone browsers
          suppress it — the press then did nothing at all. */}
      <Confirm
        open={confirmArchive}
        title="أرشفة الأوردرات"
        body={`هيتأرشف ${ordersCount(picked.size)}: ${picked.size === 1 ? "هيختفي" : "هيختفوا"} من القوايل والشغل اليومي، ${picked.size === 1 ? "وتاريخه" : "وتاريخهم"} بيفضل محفوظ.`}
        confirmLabel="أيوه، أرشف"
        tone="primary"
        busy={busy}
        onCancel={() => setConfirmArchive(false)}
        onConfirm={() => {
          setConfirmArchive(false);
          void archiveNow();
        }}
      />
    </div>
  );
}

/** The pill's fill: the state's own hue at 10%, the way the reference fills it. */
function tint(hex: string): string {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, 0.1)`;
}

/** Five page buttons around the current one, with the gaps the pager shows as an ellipsis. */
function pageWindow(current: number, count: number): (number | null)[] {
  if (count <= 7) return Array.from({ length: count }, (_, index) => index);
  const out: (number | null)[] = [0];
  const start = Math.max(1, current - 1);
  const end = Math.min(count - 2, current + 1);
  if (start > 1) out.push(null);
  for (let index = start; index <= end; index += 1) out.push(index);
  if (end < count - 2) out.push(null);
  out.push(count - 1);
  return out;
}

export default function Page() {
  return (
    <AuthGuard>
      <Shell title="الأوردرات">
        <OrdersDesk />
      </Shell>
    </AuthGuard>
  );
}

// The small marks the reference puts inside its buttons and pills. Inline SVG, no icon package: a new
// dependency for six glyphs is not a trade this screen needs.
function ExportIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M12 16V4M8 8l4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  );
}
function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function CogIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a1.7 1.7 0 0 0-1.6-1H1a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 3 9a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 9h.1a2 2 0 1 1 0 4H21a1.7 1.7 0 0 0-1.6 1Z" />
    </svg>
  );
}
function PrintIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M7 9V4h10v5M7 18H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2" />
      <path d="M7 14h10v6H7z" />
    </svg>
  );
}
function SendIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M21 3 3 10l7 3 3 7 8-17Z" />
    </svg>
  );
}
function SearchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

// The reference's own measurements, taken from its live screen: a 12px-radius white card on a
// #FAFBFC canvas, a 35px header row on #F7F9FB with 12px/600 grey labels, 60px rows, 13px text, and
// pills at 26px with an 8px radius and the state's hue at 10%. Written here rather than in
// globals.css so this screen carries its own look and cannot repaint another one.
const EO_CSS = `
.eo { display: flex; flex-direction: column; gap: 12px; color: #303030; }
.eo-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.eo-head-text h1 { font-size: 20px; font-weight: 700; margin: 0; }
.eo-head-text p { margin: 6px 0 0; font-size: 12.5px; color: #616161; }
.eo-head-actions { display: flex; gap: 8px; align-items: center; }
.eo-btn { display: inline-flex; align-items: center; gap: 6px; border-radius: 8px; font-weight: 600; cursor: pointer; border: 1px solid transparent; text-decoration: none; }
.eo-btn-dark { background: #303030; color: #fff; font-size: 12.5px; height: 28px; padding: 3px 10px; }
.eo-btn-ghost { background: #fff; color: #303030; border-color: #CDD5DF; font-size: 13px; height: 32px; padding: 5px 12px; box-shadow: 0 1px 0 rgba(26,26,26,0.08); }
.eo-btn-outline { background: #fff; color: #303030; border-color: #CDD5DF; font-size: 13px; height: 32px; padding: 5px 12px; }
.eo-btn-danger { background: transparent; color: #b42318; font-size: 12.5px; font-weight: 700; height: 32px; padding: 3px 10px; }
.eo-btn.eo-btn-danger:disabled { opacity: 1; color: #b42318; }
.eo-btn-danger:disabled:hover { background: transparent; }
.eo-btn:disabled { opacity: .45; cursor: not-allowed; }
.eo-tabcard { background: var(--surface-card); border: 1px solid var(--border-hair); border-radius: 12px; padding: 8px 12px; display: flex; align-items: center; gap: 8px; box-shadow: 0 1px 0 rgba(26,26,26,0.07), 0 1px 2px rgba(26,26,26,0.04); }
.eo-tabs { display: flex; gap: 2px; overflow-x: auto; flex: 1 1 auto; min-width: 0; scrollbar-width: none; }
.eo-tabs::-webkit-scrollbar { display: none; }
.eo-tab { border: 0; background: transparent; color: var(--text-muted); font-size: 13px; font-weight: 500; height: 30px; padding: 4px 10px; border-radius: 8px; white-space: nowrap; cursor: pointer; }
.eo-tab.is-on { background: var(--surface-sunken); color: var(--text-primary); font-weight: 600; }
.eo-filter { position: relative; display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
.eo-filter-btn { display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto; white-space: nowrap; height: 32px; padding: 0 12px; border: 1px solid #CDD5DF; border-radius: 8px; background: #fff; color: #303030; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.eo-filter-btn:hover { background: #F7F9FB; }
.eo-search { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border: 1px solid #CDD5DF; border-radius: 8px; background: #fff; color: #616161; min-width: 232px; }
.eo-search:focus-within { border-color: #98A2B3; }
.eo-search-input { border: 0; outline: 0; background: transparent; font-family: inherit; font-size: 12.5px; color: #303030; width: 100%; height: 30px; }
.eo-search-input::placeholder { color: #98A2B3; }
.eo-search-clear { border: 0; background: transparent; color: #98A2B3; cursor: pointer; font-size: 12px; padding: 0 2px; line-height: 1; }
.eo-chip-on { border: 1px solid #CDD5DF; background: #F7F9FB; border-radius: 8px; font-size: 12px; padding: 4px 8px; cursor: pointer; white-space: nowrap; }
.eo-pop { position: absolute; top: 34px; left: 0; z-index: 30; background: #fff; border: 1px solid #E3E8EF; border-radius: 10px; box-shadow: 0 12px 28px rgba(16,24,40,0.12); padding: 12px; width: 260px; }
.eo-pop-label { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: #616161; }
.eo-pop-actions { display: flex; gap: 8px; margin-top: 10px; }
.eo-pop-filter { width: 300px; display: flex; flex-direction: column; gap: 10px; }
.eo-pop-filter .eo-input { width: 100%; box-sizing: border-box; background: #fff; }
.eo-pop-dates { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.eo-pop-dates .eo-input { text-align: right; padding: 0 14px; }
.eo-pop-dates .eo-input-bad, .eo-pop-dates .eo-input-bad:focus { border-color: #BD1F13; }
.eo-pop-error { margin: 0; font-size: 11.5px; color: #BD1F13; }
.eo-input { border: 1px solid #CDD5DF; border-radius: 8px; height: 32px; padding: 0 10px; font-size: 13px; font-family: inherit; }
.eo-card { background: #fff; border: 1px solid #E3E8EF; border-radius: 12px; box-shadow: 0 1px 0 rgba(26,26,26,0.07), 0 1px 2px rgba(26,26,26,0.04); overflow: hidden; }
.eo-bulk { position: relative; background: #EDFAF2; border-radius: 12px; margin: 8px; padding: 8px 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.eo-bulk-count { font-size: 14px; }
.eo-bulk-actions { display: flex; gap: 8px; flex-wrap: wrap; }
/* الزرار بيفتح ويقفل الشريط: البانل اللي بيتقال عنه «شغال» بقى له زرار بيعمل حاجة فعلًا. */
.eo-bulk.is-collapsed .eo-bulk-actions { display: none; }
.eo-bulk-toggle { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 34px; padding: 0 12px; border: 1px solid #CDD5DF; border-radius: 8px; background: #fff; color: #303030; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.eo-bulk-badge { background: #0EA44F; color: #fff; border-radius: 999px; font-size: 11px; font-weight: 600; padding: 1px 7px; }
.eo-id-m { display: none; }
.eo-pop-status { top: 48px; right: 12px; left: auto; width: 220px; padding: 6px; }
/* A folded tab group: the button looks like a tab, its panel hangs under it. */
.eo-tabgroup { position: relative; display: inline-flex; }
.eo-pop-wide { width: 300px; display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 6px; }
.eo-pop-item { text-align: right; background: none; border: 0; border-radius: 8px; padding: 8px 10px; font: inherit; font-size: 12.5px; color: var(--text-secondary); cursor: pointer; }
.eo-pop-item:hover { background: var(--surface-sunken); }
.eo-pop-item.is-on { background: var(--accent-soft); color: var(--accent-text); font-weight: 700; }
.eo-pop-status button { display: flex; align-items: center; gap: 8px; width: 100%; border: 0; background: transparent; padding: 8px 10px; border-radius: 8px; font-size: 13px; font-family: inherit; text-align: right; cursor: pointer; }
.eo-pop-status button:hover { background: #F7F9FB; }
.eo-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.eo-note { margin: 0; padding: 8px 12px; font-size: 12.5px; color: #616161; }
.eo-error { margin: 0; color: #BD1F13; font-size: 13px; }
.eo-tablewrap { overflow-x: auto; }
.eo-table { width: 100%; min-width: 1110px; border-collapse: collapse; table-layout: fixed; }
.eo-sort { border: 0; background: transparent; font: inherit; color: inherit; cursor: pointer; padding: 0; display: inline-flex; align-items: center; gap: 4px; }
.eo-table thead th { background: #F7F9FB; color: #616161; font-size: 12px; font-weight: 600; height: 35px; padding: 6px 12px; text-align: right; border-bottom: 1px solid #E3E8EF; white-space: nowrap; }
.eo-table tbody td { height: 60px; padding: 10px 12px; font-size: 13px; border-bottom: 1px solid #E3E8EF; vertical-align: middle; }
.eo-table tbody tr:hover { background: #FBFCFE; }
.eo-table tbody tr.is-picked { background: #F5FBF7; }
.eo-c-check { width: 44px; }
.eo-c-id { width: 96px; }
.eo-c-client { width: 240px; }
.eo-c-addr { width: 186px; }
.eo-c-total { width: 88px; font-weight: 600; }
.eo-c-pay { width: 124px; }
.eo-c-status { width: 128px; }
.eo-c-ip { width: 78px; }
.eo-c-date { width: 126px; }
/* The customer cell is a flex row so the phone and the name sit side by side. Scoped to the body:
   on the header cell the same rule left the column short and put a gap beside its label. */
.eo-table td.eo-c-client { display: flex; gap: 8px; align-items: center; }
.eo-avatar { width: 30px; height: 30px; border-radius: 50%; background: rgba(14,164,79,0.1); color: #0EA44F; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
.eo-client { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.eo-name { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.eo-phone { font-size: 12px; color: #616161; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.eo-risk { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; }
.eo-risk b { font-weight: 500; font-size: 11px; }
.eo-dashes { display: inline-flex; gap: 2px; }
.eo-dashes i { width: 8px; height: 3px; border-radius: 2px; display: inline-block; }
.eo-id { font-weight: 600; color: #303030; text-decoration: none; display: block; }
.eo-view { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: #98A2B3; margin-top: 2px; }
.eo-view.is-new { color: #0ABB45; }
.eo-view-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; display: inline-block; }
.eo-flag { display: inline-block; margin-top: 2px; margin-inline-end: 4px; border-radius: 6px; padding: 1px 6px; font-size: 10.5px; font-weight: 600; }
.eo-addr { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #303030; }
.eo-pill { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; font-weight: 500; white-space: nowrap; }
.eo-date { display: block; font-size: 12px; white-space: nowrap; }
.eo-time { display: block; font-size: 12px; color: #616161; }
.eo-blank { color: #98A2B3; }
.eo-empty { text-align: center; color: #616161; font-size: 13px; height: 120px; }
.eo-pager { display: flex; align-items: center; justify-content: flex-start; gap: 16px; padding: 12px 16px; font-size: 13px; color: #616161; flex-wrap: wrap; }
.eo-pager-text { font-size: 12.5px; }
.eo-pages { display: flex; align-items: center; gap: 4px; margin-inline-start: auto; }
.eo-pages button { min-width: 30px; height: 30px; border: 1px solid transparent; background: transparent; border-radius: 8px; font-size: 12.5px; color: #303030; cursor: pointer; }
.eo-pages button.is-on { background: #F1F4F8; font-weight: 600; }
.eo-pages button:disabled { opacity: .4; cursor: not-allowed; }
.eo-gap { color: #98A2B3; }
.eo-print { display: none; }
@media print {
  .eo-head, .eo-tabcard, .eo-pager, .eo-bulk, .eo-tablewrap { display: none !important; }
  .eo-print { display: block; }
  .eo-print-sheet { border-bottom: 1px dashed #999; padding: 10px 0; font-size: 13px; }
  .eo-print-sheet h2 { font-size: 15px; margin: 0 0 4px; }
  .eo-print-sheet p { margin: 2px 0; }
}
@media (max-width: 720px) {
  .eo-head { flex-direction: column; }
  .eo-tabcard { flex-wrap: wrap; }
  .eo-filter { order: 2; width: 100%; }
  /* The panel takes the width its fields need and never wider than the screen. */
  /* The panel sizes to its fields and stops at the width of the row it hangs from, so it can never
     stick out past the screen edge. */
  .eo-pop-filter { width: max-content; max-width: 100%; }
  .eo-search { flex: 1; min-width: 0; }
  .eo-head-actions { width: 100%; }
  /* A phone gets a card per order, not a nine-column sheet she has to drag sideways: who and where the
     order stands on one line, which order and how much on the next. */
  .eo-tablewrap { overflow: visible; }
  /* The nine-column sheet sets its min-width inline, and an inline style outranks this block:
     the phone kept an 882px table and the empty row centred itself off screen. */
  .eo-table { display: block; min-width: 0 !important; }
  /* The empty row is one cell spanning nine columns on a desk; inside the phone card grid it landed
     in the 28px checkbox column and read as a broken column. Give it the full card. */
  .eo-table td.eo-empty { grid-column: 1 / -1; height: auto; padding: 28px 0; }
  .eo-table thead { display: none; }
  .eo-table tbody { display: block; }
  .eo-table tr { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: start; gap: 4px 8px; border: 1px solid #E3E8EF; border-radius: 12px; padding: 10px 12px; margin: 0 0 8px; }
  .eo-table td { display: block; width: auto; height: auto; padding: 0; }
  /* The row rule is more specific than the cell rule above, so a card needs it named to lose its
     table borders: two hairlines used to cut across the customer block. */
  .eo-table tbody td { border: 0; }
  /* A row cell is a 60px table cell on a desk; in a card it has to grow with what it holds, and the
     avatar has to sit beside the first line instead of above it. */
  .eo-table td.eo-c-client { display: flex; align-items: flex-start; gap: 8px; }
  .eo-table td.eo-c-addr, .eo-table td.eo-c-ip, .eo-table td.eo-c-date, .eo-table td.eo-c-pay { display: none; }
  .eo-c-check { grid-column: 1; grid-row: 1; align-self: center; }
  .eo-c-client { grid-column: 2 / 4; grid-row: 1; }
  /* The cell rule above outranks a bare class, so a hidden cell has to name the table too. */
  .eo-table td.eo-c-id { display: none; }
  /* Money sits on the row's start edge (the right in Arabic) and the pill on the far end, so the gap
     between them reads as the separator instead of one clump in the middle. */
  .eo-c-total { grid-column: 1 / 3; grid-row: 2; justify-self: start; text-align: start; font-weight: 700; }
  .eo-c-status { grid-column: 3; grid-row: 2; }
  /* Order number, customer and phone share the first line; the money and the status pill sit together
     on the second one. The reference's risk meter reads as a broken dashed line in Arabic, so the
     label carries it alone here. */
  .eo-client { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 6px; row-gap: 2px; align-items: baseline; }
  .eo-id-m { display: inline; grid-area: 1 / 1; font-size: 13px; font-weight: 700; color: #303030; }
  .eo-name { grid-area: 1 / 2; }
  .eo-phone { grid-area: 2 / 1 / 3 / 3; }
  .eo-risk { grid-area: 3 / 1 / 4 / 3; }
  .eo-dashes { display: none; }
  .eo-avatar { align-self: center; }
  .eo-bulk { padding: 8px; }
  .eo-bulk-toggle { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: 100%; height: 34px; border: 1px solid #CDD5DF; border-radius: 8px; background: #fff; color: #303030; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
  .eo-bulk-count { display: none; }
  .eo-bulk-actions { display: none; width: 100%; flex-direction: column; }
  .eo-bulk-actions .eo-btn { width: 100%; justify-content: flex-start; }
  .eo-bulk.has-picks .eo-bulk-toggle { display: none; }
  .eo-bulk.has-picks .eo-bulk-count, .eo-bulk.is-open .eo-bulk-count { display: inline; }
  .eo-bulk.has-picks .eo-bulk-actions, .eo-bulk.is-open .eo-bulk-actions { display: flex; }
  .eo-view { display: none; }
}
`;
