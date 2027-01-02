"use client";
// Customers: the people behind the orders, one row per phone number.
//
// There is no customers table and there should not be one yet: the orders are the truth, and a name
// typed at checkout is not an account. Grouping the orders by phone gives the merchant what she
// actually needs — who ordered, how many times, how much, and when last — without inventing a record
// nobody agreed to keep.
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, EmptyState, Input, Modal, PageHeader, Select } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { arabicStamp, orderStateOf } from "@/lib/orders/parity";
import { normalizePhone } from "@/lib/orders/blocklist";
import { isLostStatus } from "@/lib/cod/revenue";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { useTeamRole } from "@/lib/auth/role";
import { emptyAnswer } from "@/lib/ui/empty-state";
import { humanError } from "@/lib/ui/error-text";
import { money } from "@/lib/money/format";
import { archiveActionLabel, archiveNotice, archivedSet, visibleCustomers } from "@/lib/store/customer-archive";

type OrderRow = {
  id: string;
  name: string;
  phone: string;
  governorate: string;
  total: number | null;
  status: string;
  created_at: string;
};

type Customer = {
  phone: string;
  name: string;
  governorate: string;
  orders: number;
  spent: number;
  lastAt: string;
  lastStatus: string;
  cancelled: number;
  lastOrderId: string;
};

// «ملغي» is the one definition in `lib/cod/revenue.ts`. This screen used to keep its own four-key
// list, which was missing «ملغى» and every spelling the rows actually carry — a cancelled order was
// counted as money spent on the customer list and as a loss everywhere else.

function stateOf(raw: string): { label: string; key: string } {
  const state = orderStateOf(raw ?? "");
  return { label: state.label, key: state.key };
}

// The order states are named once in lib/orders/parity.ts; this only decides which kit tone carries
// each one, so «تم إلغاء الطلب» is red here for the same reason it is red on /orders.
const TONE: Record<string, "neutral" | "info" | "success" | "warning" | "error"> = {
  new: "warning", confirmed: "success", preparing: "info", awaiting_shipment: "info", shipped: "info",
  delivered: "success", cancelled: "error", shipment_returned: "error", return_requested: "warning",
  returning: "warning", returned: "error",
};


// The same stamp every other screen writes: «30 ديسمبر 2026», Latin digits with the Arabic month.
// `toLocaleDateString("ar-EG-u-nu-latn")` was printing «30‏/12‏/2026» here — the one screen that mixed
// Arabic-Indic digits into a page whose money and dates are Latin.
function day(iso: string): string {
  return arabicStamp(iso) || iso;
}


// One row per customer. Under 1100px it is a card that stacks; at 1100px and up the same seven cells
// become columns so money, status and buttons line up down the page instead of drifting row to row.
const CSS = `
.cust-list { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--space-2); }
.cust-row { background: var(--surface-card); border: 1px solid var(--border-hair); border-radius: var(--radius-card); padding: 12px 14px; display: grid; gap: 10px; min-width: 0; }
.cust-name { display: flex; gap: 8px; align-items: center; min-width: 0; }
.cust-link { font-size: var(--text-sm); font-weight: var(--weight-title); color: var(--text-primary); text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cust-link:hover { text-decoration: underline; }
.cust-phone { font-size: var(--text-13); color: var(--text-secondary); text-align: start; font-variant-numeric: tabular-nums; }
.cust-gov, .cust-orders { font-size: var(--text-xs); color: var(--text-muted); }
.cust-money { font-size: var(--text-sm); font-weight: var(--weight-title); color: var(--text-primary); font-variant-numeric: tabular-nums; }
.cust-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.cust-wa { font-size: var(--text-xs); font-weight: var(--weight-strong); color: var(--accent-text); background: var(--surface-card); border: 1px solid var(--border-default); border-radius: var(--radius-field); padding: 6px 12px; min-height: 32px; display: inline-flex; align-items: center; gap: 6px; text-decoration: none; }
.cust-wa:hover { border-color: var(--accent-line); }
.cust-search { min-width: 0; width: 100%; max-width: 420px; box-sizing: border-box; border: 1px solid var(--border-default); border-radius: var(--radius-field); padding: 10px 12px; font-size: var(--text-sm); background: var(--surface-card); color: var(--text-primary); font-family: inherit; }
.cust-search:focus-visible { outline: 2px solid var(--accent-line); outline-offset: 1px; }
@media (min-width: 1100px) {
  .cust-row { grid-template-columns: minmax(150px, 1.5fr) 120px 84px minmax(170px, 1.4fr) 150px 96px 176px; align-items: center; gap: 14px; }
  .cust-actions { justify-content: flex-end; }
  .cust-money { text-align: end; }
}
`;

function CustomersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  /** عدد الأوردرات في المساحة كلها. `null` = مش معروف، والشاشة بتقول كده. */
  const [orderTotal, setOrderTotal] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  // المساحة اللي الشاشة بتقرا بيها — نفسها اللي الدور بيتقرا عليها. قراية الدور على غيرها بتدّي
  // «مش عضو» لمالك، وقراية البيانات على غيرها بتدّي صفر لمساحة فيها عملاء.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const params = useSearchParams();
  // The search and the sort live in the URL: «أكبر 5 عملاء» is a link the merchant can keep.
  const query = params.get("q") ?? "";
  const sort = params.get("sort") ?? "spent";
  const only = params.get("only") ?? "";
  // The tag is the merchant's own filing on a customer (`store_customer_notes`, 0191): a note you can
  // only read one customer at a time is a note she never comes back to.
  const tag = params.get("tag") ?? "";
  const filtered = Boolean(query || only || sort !== "spent" || tag);
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value.trim()) next.set(key, value.trim());
    else next.delete(key);
    const search = next.toString();
    router.replace(search ? `/customers/?${search}` : "/customers/", { scroll: false });
  };
  // The numbers the desk has blocked, read once with the caller's own token so the button can say
  // what it will do instead of guessing. The write itself goes through the server route.
  const [blocked, setBlocked] = useState<Record<string, boolean>>({});
  // The archived customers, keyed the way the list compares them, and whether the archive tab is open.
  const [archived, setArchived] = useState<Set<string>>(new Set());
  const [showArchived, setShowArchived] = useState(false);
  // What the merchant wrote on each number: the note (shown as a line on the row) and the tags (the
  // filter). Read once for the whole list, keyed the way the list keys a customer.
  const [notes, setNotes] = useState<Record<string, { note: string | null; tags: string[] }>>({});
  // The number the desk is about to block or unblock. Blocking is a decision about a person, so it is
  // asked in the app's own dialog, not in the browser's grey confirm box.
  const [pendingBlock, setPendingBlock] = useState<Customer | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // هل البحث اتنفّذ في القاعدة؟ لو أيوه، فلتر المتصفح مايشتغلش تاني: الدالة بتجذّر الكلمة
  // («هديه» تلاقي «بالهدية»)، وإعادة الفلترة بالنص الحرفي بتشيل الصفوف اللي لقاها البحث.
  const [searchedInDb, setSearchedInDb] = useState(false);

  useEffect(() => {
    // البحث بيتأخر جزء من الثانية عن الكتابة: كل حرف في العنوان كان هيعمل نداء لقاعدة البيانات،
    // والبحث اللي في القاعدة هو اللي بيلاقي «بالهدية» من «هديه» والتليفون المتخزن بكود الدولة.
    let dropped = false;
    const timer = setTimeout(() => {
      void (async () => {
        // Five hundred is the newest window, not the whole archive: the screen says so under the count
        // instead of pretending a partial read is every customer the store ever had.
        const client = supabase();
        const workspace = await activeWorkspaceId(client as unknown as Parameters<typeof activeWorkspaceId>[0]);
        if (dropped) return;
        setWorkspaceId(workspace.id);
        if (!workspace.id) {
          setError("مفيش مساحة عمل على الحساب ده.");
          setState("error");
          return;
        }
        // البحث في القاعدة (`store_search_customers`): بيرجع أرقام العملاء اللي طابقوا — بالاسم أو
        // بالتليفون ببادئته أو بالمحافظة — من كل الأوردرات، مش من آخر ٥٠٠ بس. `null` معناها إن البحث
        // ماشتغلش (الدالة لسه ماوصلتش للقاعدة) وساعتها الفلتر القديم في المتصفح بيفضل شغال.
        const needle = query.trim();
        let phones: string[] | null = null;
        if (needle) {
          const hits = await supabase().rpc("store_search_customers", {
            p_workspace_id: workspace.id,
            p_query: needle,
            p_limit: 200,
          });
          if (dropped) return;
          if (!hits.error) {
            phones = ((hits.data ?? []) as Array<{ phone: string | null }>)
              .map((row) => row.phone ?? "")
              .filter((phone) => phone !== "");
          }
        }
        setSearchedInDb(phones !== null);
        if (phones && !phones.length) {
          // بحث مالوش نتيجة مش «قراية فشلت»: القايمة بتفضل فاضية والشاشة بتقول إن مفيش عميل بالبحث ده.
          setOrders([]);
          setOrderTotal(0);
          setState("ready");
          return;
        }
        // One shop's customers: two stores' orders merged into one list made the same phone look like a
        // customer of a store it never ordered from.
        // عدّ الأوردرات الحقيقي مع القراية: القايمة بتتبني من آخر ٥٠٠ أوردر، والقاعدة ممكن يكون فيها ١٠٠ ألف.
        // من غير العدّ، القايمة الناقصة بتقرا كأنها كل العملاء.
        // وفي وضع البحث بنقرا أوردرات العملاء المطابقين كلهم (مش الأوردر المطابق بس) — عشان عدد
        // الأوردرات والإجمالي بتاع العميل يفضلوا صح، مايقراوش ١ لأن اسمه جه في أوردر واحد.
        const base = client
          .from("landing_orders")
          .select("id,name,phone,governorate,total,status,created_at", { count: "exact" })
          .eq("workspace_id", workspace.id);
        const read = await (phones ? base.in("phone", phones) : base).order("created_at", { ascending: false }).limit(500);
        if (dropped) return;
        if (read.error) {
          setError(humanError(read.error));
          setState("error");
          return;
        }
        setOrders((read.data ?? []) as OrderRow[]);
        setOrderTotal(typeof read.count === "number" ? read.count : null);
        setState("ready");
        const gone = await supabase().from("store_customer_archive").select("phone").eq("workspace_id", workspace.id);
        if (!gone.error) setArchived(archivedSet(((gone.data ?? []) as Array<{ phone: string }>)));
        const marks = await supabase().from("blocked_phones").select("phone");
        if (!marks.error) {
          const map: Record<string, boolean> = {};
          // The blocklist stores the number the way the block route normalises it (`1000000099`), while
          // an order carries what the customer typed (`0100000099`). Comparing the raw strings made the
          // pill never come back after a reload — the write landed and the screen said otherwise.
          for (const row of (marks.data ?? []) as { phone: string }[]) map[normalizePhone(row.phone)] = true;
          setBlocked(map);
        }
        const written = await supabase()
          .from("store_customer_notes")
          .select("phone,note,tags")
          .eq("workspace_id", workspace.id)
          .is("deleted_at", null);
        if (!written.error) {
          const map: Record<string, { note: string | null; tags: string[] }> = {};
          for (const row of (written.data ?? []) as { phone: string; note: string | null; tags: string[] | null }[]) {
            map[normalizePhone(row.phone)] = { note: row.note, tags: Array.isArray(row.tags) ? row.tags : [] };
          }
          setNotes(map);
        }
      })();
    }, query.trim() ? 350 : 0);
    return () => {
      dropped = true;
      clearTimeout(timer);
    };
  }, [query]);

  const customers = useMemo(() => {
    const map = new Map<string, Customer>();
    for (const order of orders) {
      const key = (order.phone ?? "").trim();
      if (!key) continue;
      const found = map.get(key);
      const total = Number.isFinite(order.total) ? Number(order.total) : 0;
      const cancelled = isLostStatus(order.status);
      if (!found) {
        map.set(key, {
          phone: key,
          name: order.name,
          governorate: order.governorate,
          orders: 1,
          spent: cancelled ? 0 : total,
          lastAt: order.created_at,
          lastStatus: order.status ?? "",
          cancelled: cancelled ? 1 : 0,
          lastOrderId: order.id,
        });
      } else {
        found.orders += 1;
        if (!cancelled) found.spent += total;
        if (cancelled) found.cancelled += 1;
        if (order.created_at > found.lastAt) {
          found.lastAt = order.created_at;
          found.name = order.name;
          found.governorate = order.governorate;
          found.lastStatus = order.status ?? "";
          found.lastOrderId = order.id;
        }
      }
    }
    return [...map.values()].sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
  }, [orders]);
  // الدور على نفس المساحة اللي فوق: مشاهد = قراية مسموحة، غير عضو = «مش من حقك».
  const { status: roleStatus, role, canEdit, loading: roleLoading } = useTeamRole(workspaceId);
  const empty = emptyAnswer({ status: roleStatus, role, count: customers.length, noun: "عملاء" });
  // سبب مكتوب جنب الزرار المعطّل — بدل «مش مسموح».
  const noWriteWhy = "دورك مشاهد — الشاشة دي بتتقرا بس. عشان تكتب، خلّي المالك يرفع دورك لتعديل.";

  // Blocking is about the number, so the route is handed the customer's newest order and it resolves
  // the phone from the row itself — this screen never types a phone into a write.
  const mark = async (row: Customer) => {
    const key = normalizePhone(row.phone);
    const next = !blocked[key];
    setBusy(row.phone);
    setNotice(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/orders/block", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId: row.lastOrderId, action: next ? "block" : "unblock" }),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!reply.ok || !body.ok) {
        setNotice(body.message ?? "الحظر مااتحفظش.");
        return;
      }
      setBlocked((prev) => {
        const copy = { ...prev };
        if (next) copy[key] = true;
        else delete copy[key];
        return copy;
      });
      setNotice(next ? `الرقم ${row.phone} اتحظر.` : `الحظر اتشال عن ${row.phone}.`);
    } finally {
      setBusy(null);
    }
  };

  /** The button on a row asks; the dialog is what actually writes. */
  const ask = (row: Customer) => setPendingBlock(row);

  // Archiving writes one row and then reads it back: the answer decides the screen, not the request.
  async function toggleArchive(phone: string) {
    const key = normalizePhone(phone);
    const next = !archived.has(key);
    setBusy(`archive:${phone}`);
    setNotice(null);
    try {
      const { data: session } = await supabase().auth.getSession();
      const token = session.session?.access_token ?? "";
      if (!token) {
        setNotice("فشل: محتاج تسجيل دخول.");
        return;
      }
      if (!workspaceId) {
        setNotice("فشل: مفيش متجر مفتوح.");
        return;
      }
      const response = await fetch("/api/customers/archive", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ phone: key, archived: next, workspaceId }),
      });
      const out = (await response.json()) as { ok?: boolean; archived?: boolean; message?: string };
      if (!response.ok || !out.ok) {
        setNotice(`فشل: ${out.message ?? "الأرشفة مااتحفظتش."}`);
        return;
      }
      setArchived((was) => {
        const nextSet = new Set(was);
        if (out.archived) nextSet.add(key);
        else nextSet.delete(key);
        return nextSet;
      });
      setNotice(archiveNotice(Boolean(out.archived)));
    } catch {
      setNotice("فشل: مقدرناش نتصل بالسيرفر.");
    } finally {
      setBusy(null);
    }
  }

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    // The archive is a tab, not a filter the merchant has to remember: the list shows the customers who
    // are still being served, and the tab shows the ones who were put away.
    let rows = visibleCustomers(customers, archived, showArchived);
    if (only === "repeat") rows = rows.filter((row) => row.orders > 1);
    // البحث اللي في القاعدة هو اللي اتقال، فمفيش فلتر نصي تاني فوقه — إلا لو الدالة لسه ماوصلتش.
    if (needle && !searchedInDb) rows = rows.filter((row) => row.phone.includes(needle) || row.name.toLowerCase().includes(needle) || row.governorate.includes(needle));
    if (tag) rows = rows.filter((row) => (notes[normalizePhone(row.phone)]?.tags ?? []).includes(tag));
    if (sort === "orders") return [...rows].sort((a, b) => b.orders - a.orders);
    if (sort === "last") return [...rows].sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0));
    if (sort === "name") return [...rows].sort((a, b) => a.name.localeCompare(b.name, "ar"));
    return [...rows].sort((a, b) => b.spent - a.spent);
  }, [customers, query, only, sort, tag, notes, archived, showArchived, searchedInDb]);

  const noteTags = [...new Set(Object.values(notes).flatMap((entry) => entry.tags))].sort();
  const repeat = customers.filter((row) => row.orders > 1).length;
  const spentTotal = customers.reduce((sum, row) => sum + row.spent, 0);

  return (
    <Shell title="العملاء">
      <style>{CSS}</style>
      <PageHeader
        eyebrow="العملاء"
        title="العملاء"
        description="كل عميل برقم موبايله، عدد أوردراته، وإجمالي اللي دفعه — من الأوردرات نفسها، من غير سجل عميل مخترع."
      />

      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {/* العملاء بيتجمعوا من الأوردرات اللي وصلت: العدّاد بيقول «معروض» و«من كام أوردر»، مايقولش
              إنه عدد عملاء المتجر. */}
          <Badge tone={orderTotal !== null && orderTotal > orders.length ? "warning" : "neutral"}>
            {state === "loading"
              ? "بنقرا…"
              : state === "error"
                ? "القراية فشلت"
                : searchedInDb
                  // بحث في القاعدة: الرقم ده نتيجة البحث، مش «عدد عملاء المتجر».
                  ? `${customers.length} عميل مطابق`
                  : orderTotal !== null && orderTotal > orders.length
                    ? `${customers.length} عميل من آخر ${orders.length} أوردر (المتجر فيه ${orderTotal.toLocaleString("en-US")})`
                    : `${customers.length} عميل`}
          </Badge>
          {state === "ready" ? <Badge tone="info">{repeat} عميل متكرر</Badge> : null}
          {state === "ready" ? <Badge tone="success">{money(spentTotal)} إجمالي</Badge> : null}
          {state === "ready" ? (
            <Badge tone={orderTotal !== null && orderTotal > orders.length ? "warning" : "neutral"}>
              {orderTotal === null
                ? `${orders.length} أوردر (العدد الكلي مش معروف)`
                : searchedInDb
                  ? `${orderTotal.toLocaleString("en-US")} أوردر للعملاء المطابقين${orderTotal > orders.length ? ` — معروض ${orders.length}` : ""}`
                  : orderTotal > orders.length
                    ? `آخر ${orders.length} أوردر من ${orderTotal.toLocaleString("en-US")} — العملاء من الجزء ده بس`
                    : `${orderTotal.toLocaleString("en-US")} أوردر`}
            </Badge>
          ) : null}
        </div>

        {state === "error" ? <Banner tone="error" title="قراية العملاء فشلت">{error}</Banner> : null}

        <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", alignItems: "end" }}>
          <Input label="بحث" value={query} onChange={(next) => setParam("q", next)} placeholder="اسم أو موبايل أو محافظة" />
          <Select
            label="الترتيب"
            value={sort}
            onChange={(next) => setParam("sort", next)}
            options={[
              { value: "spent", label: "الأكتر دفعًا" },
              { value: "orders", label: "الأكتر أوردرات" },
              { value: "last", label: "آخر أوردر" },
              { value: "name", label: "الاسم" },
            ]}
          />
          <Select
            label="نوع العميل"
            value={only}
            onChange={(next) => setParam("only", next)}
            options={[
              { value: "", label: "الكل" },
              { value: "repeat", label: "اشترى أكتر من مرة" },
            ]}
          />
          <Select
            label="الوسم"
            value={tag}
            onChange={(next) => setParam("tag", next)}
            options={[{ value: "", label: "الكل" }, ...noteTags.map((name) => ({ value: name, label: name }))]}
          />
          <Button kind="secondary" onClick={() => router.replace("/customers/", { scroll: false })} disabled={!filtered}>امسحي الفلتر</Button>
          <Button kind={showArchived ? "primary" : "secondary"} onClick={() => setShowArchived((was) => !was)}>
            {showArchived ? "رجوع للقايمة" : "المؤرشف"}
          </Button>
        </div>

        {state === "ready" && !customers.length ? (
          empty.kind === "forbidden" ? (
            // صفر على بيانات موجودة أسوأ من رسالة حجب: التاجر بيفتكر شغله ضاع.
            <Banner tone="error" title="مش من حقك تشوف العملاء">{empty.text}</Banner>
          ) : empty.kind === "unknown" ? (
            <Banner tone="info" title="بنتأكد من صلاحيتك">{empty.text}</Banner>
          ) : (
            <EmptyState
              art="customers"
              title="مفيش عملاء لسه"
              description="أول أوردر يتعمل على المتجر بيظهر هنا كعميل بنفس رقم الموبايل اللي اكتب في الشيك أوت."
            />
          )
        ) : null}

        {state === "ready" && customers.length > 0 && shown.length === 0 ? (
          <EmptyState art="customers" title="مفيش عميل بالبحث ده" description="جرّبي جزء من الاسم، أو رقم الموبايل، أو اسم المحافظة." />
        ) : null}

        {shown.length ? (
          <ul className="cust-list">
            {shown.slice(0, 200).map((row) => {
              const key = normalizePhone(row.phone);
              const isBlocked = Boolean(blocked[key]);
              const last = row.lastStatus ? stateOf(row.lastStatus) : null;
              return (
                <li key={row.phone} className="cust-row" data-cust-row>
                  <div className="cust-name">
                    <Link href={`/customers/${row.phone}`} className="cust-link">{row.name}</Link>
                    {isBlocked ? <Badge tone="error">محظور</Badge> : null}
                  </div>
                  <div className="cust-phone" dir="ltr">{row.phone}</div>
                  <div className="cust-gov">{row.governorate}</div>
                  {notes[normalizePhone(row.phone)] ? (
                    <div className="cust-gov" style={{ display: "grid", gap: 2 }}>
                      {(notes[normalizePhone(row.phone)]?.tags ?? []).length ? (
                        <span style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {(notes[normalizePhone(row.phone)]?.tags ?? []).map((name) => (
                            <Badge key={name} tone="info">{name}</Badge>
                          ))}
                        </span>
                      ) : null}
                      {notes[normalizePhone(row.phone)]?.note ? (
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{notes[normalizePhone(row.phone)]?.note}</span>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="cust-orders">
                    {row.orders} أوردر{row.cancelled ? ` · ${row.cancelled} ملغي` : ""} · آخر أوردر {day(row.lastAt)}
                  </div>
                  <div>
                    {last ? (
                      <Badge tone={TONE[last.key] ?? "neutral"}>{last.label}</Badge>
                    ) : (
                      <Badge tone="neutral">مش مسجلة</Badge>
                    )}
                  </div>
                  <div className="cust-money">{money(row.spent)}</div>
                  <div className="cust-actions">
                    <a className="cust-wa" href={`https://wa.me/2${row.phone.replace(/^0/, "")}`} target="_blank" rel="noreferrer">واتساب</a>
                    {/* الحظر كتابة. المشاهد بيقرا كل حاجة ومايكتبش — زرار بيدوس عليه وبيرجع مرفوض
                        أسوأ من زرار مش موجود: بيقول له «جرّب» وهو مش من حقه. */}
                    {roleLoading ? null : canEdit ? (
                      <>
                        <Button
                          size="sm"
                          kind={isBlocked ? "secondary" : "destructive"}
                          loading={busy === row.phone}
                          onClick={() => ask(row)}
                        >
                          {isBlocked ? "إلغاء الحظر" : "حظر"}
                        </Button>
                        <Button size="sm" kind="secondary" loading={busy === `archive:${row.phone}`} onClick={() => toggleArchive(row.phone)}>
                          {archiveActionLabel(archived.has(key))}
                        </Button>
                      </>
                    ) : (
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>قراءة بس</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}

        {notice ? (
          <Banner tone={notice.includes("فشل") || notice.includes("مااتحفظش") ? "error" : "success"} onClose={() => setNotice(null)}>
            {notice}
          </Banner>
        ) : null}
        {shown.length > 200 ? (
          <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", margin: 0 }}>معروض أول 200 — استخدمي البحث لتضييق القايمة.</p>
        ) : null}
      </div>
          <Modal
        open={pendingBlock !== null}
        title={pendingBlock && blocked[normalizePhone(pendingBlock.phone)] ? "إلغاء حظر الرقم" : "حظر الرقم"}
        onClose={() => setPendingBlock(null)}
        footer={
          <>
            <Button kind="secondary" onClick={() => setPendingBlock(null)}>إلغاء</Button>
            <Button why={roleLoading || !canEdit ? noWriteWhy : undefined} disabled={roleLoading || !canEdit}
              kind={pendingBlock && blocked[normalizePhone(pendingBlock.phone)] ? "secondary" : "destructive"}
              onClick={() => {
                const row = pendingBlock;
                setPendingBlock(null);
                if (row) void mark(row);
              }}
            >
              {pendingBlock && blocked[normalizePhone(pendingBlock.phone)] ? "شيل الحظر" : "احظر"}
            </Button>
          </>
        }
      >
        {pendingBlock ? (
          <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.8 }}>
            {blocked[normalizePhone(pendingBlock.phone)]
              ? `هنشيل الحظر عن ${pendingBlock.phone}، والأوردرات الجديدة من الرقم ده هتتسجل عادي.`
              : `هنحظر ${pendingBlock.phone} — أي أوردر جديد من الرقم ده هيتعلّم محظور، ومش هيتحسب في التقارير.`}
          </p>
        ) : null}
      </Modal>
</Shell>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div style={{ height: 200 }} />}>
      <CustomersPage />
    </Suspense>
  );
}
