"use client";
// Returns: what came back, why, and what it did to the shelf.
//
// The merchant's question is never «how many returns» — it is «which parcel is sitting here waiting for
// me». So the screen is one list ordered by when the return was asked for, a strip of the four states it
// moves through, and one button per row that makes the next move. The restock happens with «مستلم»: the
// database does it inside the same call that changes the state, so a return can never read as received
// while the pieces are still missing from stock.
//
// Every number here is a number the return recorded. An amount nobody decided yet prints «مش متحدد»,
// never a zero dressed as a refund.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Button, EmptyState, Input, Modal, PageHeader, Select, Skeleton, Table, Tabs, Textarea } from "@/components/ui/kit";
import { egp } from "@/lib/store/money";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { linesFromOrder, soldLines, stripQuantity } from "@/lib/cod/return-caps";
import { roundMoney } from "@/lib/money/round";
import { useWrite } from "@/lib/auth/write";

type Item = { id: string; title: string; quantity: number; restock: boolean };
type ReturnRow = {
  id: string;
  order_id: string;
  status: string;
  reason: string;
  note: string | null;
  amount: number | null;
  requested_at: string;
  approved_at: string | null;
  received_at: string | null;
  refunded_at: string | null;
  created_at: string;
  landing_orders: { order_no: number | null; name: string | null; phone: string | null; total: number | null } | null;
  store_return_items: Item[] | null;
};

type OrderHit = {
  id: string;
  order_no: number | null;
  name: string | null;
  phone: string | null;
  total: number | null;
  bundle: string | null;
  status: string;
  created_at: string;
  product_id: string | null;
  variant_id: string | null;
  quantity: number | null;
  /** The order's own lines — what a cart order actually sold. */
  items?: Array<{ product_id: string | null; variant_id: string | null; name: string | null; qty: number }>;
  /** Units already returned on this order, and money already refunded against it. */
  returned_qty?: number;
  refunded?: number;
};
type Product = { id: string; name: string; price: number | null; variants: Array<{ id: string; label: string; stock: number | null }> };

const STATUS_LABEL: Record<string, string> = {
  requested: "طلب إرجاع",
  approved: "موافق عليه",
  received: "وصل المخزن",
  refunded: "اترد المبلغ",
};
const STATUS_TONE: Record<string, "success" | "warning" | "info" | "neutral"> = {
  requested: "warning",
  approved: "info",
  received: "success",
  refunded: "neutral",
};
const REASON_LABEL: Record<string, string> = {
  defective: "عيب صناعة",
  damaged: "وصل تالف",
  wrong_item: "صنف غلط",
  not_as_described: "مش زي الوصف",
  late: "اتأخر",
  changed_mind: "غيّر رأيه",
  other: "سبب تاني",
};
const NEXT_STEP: Record<string, { status: string; label: string }> = {
  requested: { status: "approved", label: "وافق" },
  approved: { status: "received", label: "استلم وارجع المخزون" },
  received: { status: "refunded", label: "سجّل رد المبلغ" },
};

const TABS = [
  { id: "all", label: "الكل" },
  { id: "requested", label: "طلبات جديدة" },
  { id: "approved", label: "موافق عليها" },
  { id: "received", label: "وصلت المخزن" },
  { id: "refunded", label: "اترد مبلغها" },
];

function stamp(value: string | null): string {
  if (!value) return "مش متسجل";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "مش متسجل";
  return date.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
}

async function token(): Promise<string> {
  const { supabase } = await import("@/lib/supabase");
  const { data } = await supabase().auth.getSession();
  return data.session?.access_token ?? "";
}

export default function ReturnsPage() {
  const [rows, setRows] = useState<ReturnRow[]>([]);
  // الكتابة محتاجة صلاحية تعديل — المشاهد بيقرا بس، والسبب مكتوب جنب الزرار.
  const write = useWrite();
  const readOnly = write.readOnly;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const t = await token();
      if (!t) throw new Error("لازم تسجل دخول الأول.");
      const params = new URLSearchParams();
      if (tab !== "all") params.set("status", tab);
      if (search.trim()) params.set("q", search.trim());
      // المتجر المفتوح بيتبعت مع الطلب: من غيره الـAPI بيرجع لمساحة الحساب، والعضو في متجرين كان
      // بيشوف مرتجعات متجر تاني تحت اسم المتجر ده.
      const { chosenWorkspace } = await import("@/lib/workspaces/active");
      const opened = chosenWorkspace() ?? "";
      if (opened) params.set("workspace", opened);
      const res = await fetch(`/api/returns?${params.toString()}`, { headers: { authorization: `Bearer ${t}` } });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; returns?: ReturnRow[]; message?: string };
      if (!res.ok || body.ok === false) throw new Error(body.message || "المرتجعات مجابتش.");
      setRows(body.returns ?? []);
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    void load();
  }, [load]);

  // The box filters as it is typed: a merchant on the phone does not press Enter.
  useEffect(() => {
    const typed = draft.trim();
    const timer = setTimeout(() => setSearch(typed), 350);
    return () => clearTimeout(timer);
  }, [draft]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const row of rows) map[row.status] = (map[row.status] ?? 0) + 1;
    return map;
  }, [rows]);

  async function move(row: ReturnRow, refund?: number) {
    const next = NEXT_STEP[row.status];
    if (!next) return;
    // ضغطة تانية على نفس الصف وهي شغالة بتبعت طلب تاني: مرتجع اتسجل مرتين في ١٣ دقيقة من دبل-كليك.
    // الحراسة هنا على مستوى الشاشة، و`disabled` على الزرار بيمنع الضغطة من أصلها.
    if (busy === row.id) return;
    setBusy(row.id);
    setError(null);
    try {
      const t = await token();
      const res = await fetch("/api/returns", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
        body: JSON.stringify({ action: "status", id: row.id, status: next.status, ...(refund === undefined ? {} : { amount: refund }) }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; hint?: string; restockTracked?: boolean | null };
      if (!res.ok || body.ok === false) {
        setLastAttempt({ row, ...(refund === undefined ? {} : { refund }) });
        throw new Error(body.hint ? `${body.message} — ${body.hint}` : body.message || "الخطوة ماتنفذتش.");
      }
      setLastAttempt(null);
      // A money action says the money and the number. «اتسجلت الخطوة.» over a refund of 399 told the
      // merchant that something happened, not that 399 left the shop.
      setToast(
        refund !== undefined
          ? `اتسجل رد مبلغ ${egp(refund)} على المرتجع — الفلوس رجعت للعميل.`
          : next.status === "received"
            ? body.restockTracked === true
              ? "اتسجل وصول المرتجع ورجعت الكميات للمخزون."
              : body.restockTracked === false
                ? "اتسجل وصول المرتجع. المنتج ده رصيده مش متتبَّع، فمفيش كمية رجعت للكتالوج — ظبّط الرصيد لو بتعدّه."
                : "اتسجل وصول المرتجع. مقدرناش نتأكد إن الكميات رجعت — راجع رصيد المنتج."
            : `اتسجلت الخطوة: ${STATUS_LABEL[next.status] ?? next.status}.`,
      );
      await load();
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setBusy(null);
    }
  }

  // آخر محاولة فشلت: الزرار «جرّب تاني» كان بينادي `load()` — يعني بيعيد قراءة القايمة و**مش بيبعت
  // الطلب تاني**. المستخدم شايف محاولة وهي مش بتحاول. دلوقتي بنحفظ المحاولة نفسها ونعيدها.
  const [lastAttempt, setLastAttempt] = useState<{ row: ReturnRow; refund?: number } | null>(null);

  const [open, setOpen] = useState(false);
  // Refunding is money leaving the shop. It is asked once, in the app's own dialog, with the amount and
  // the order in front of the person pressing it — not a single unguarded click.
  const [refunding, setRefunding] = useState<ReturnRow | null>(null);
  // What actually went back. The order's total is only the starting number: a partial refund is the
  // normal case, so the field is editable and the recorded amount is the one the merchant typed.
  const [refundAmount, setRefundAmount] = useState("");
  const [refundProblem, setRefundProblem] = useState<string | null>(null);

  return (
    <AuthGuard>
      <Shell title="المرتجعات">
        <PageHeader
          title="المرتجعات"
          description="كل حاجة راجعة من عميل: السبب، الكمية، وحالة الفلوس — ولما تستلمها بترجع للمخزون لوحدها."
          actions={
            <Button why={readOnly ? write.why : undefined} disabled={readOnly} onClick={() => setOpen(true)}>سجّل المرتجع</Button>
          }
        />

        {error ? (
          <div style={{ marginBottom: 12 }}>
            <div role="alert" style={{ background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-card)", padding: "10px 14px", color: "var(--text-primary)", fontSize: "var(--text-13)" }}>
              {error}{" "}
              <button
                type="button"
                onClick={() => {
                  // المحاولة الفاشلة بتتبعت تاني بنفس الصف ونفس المبلغ — مش إعادة قراءة القايمة.
                  if (lastAttempt) void move(lastAttempt.row, lastAttempt.refund);
                  else void load();
                }}
                style={{ background: "none", border: 0, color: "var(--accent-text)", cursor: "pointer", font: "inherit", textDecoration: "underline" }}
              >
                {lastAttempt ? "جرّب تاني" : "حدّث"}
              </button>
            </div>
          </div>
        ) : null}

        {toast ? (
          <div style={{ marginBottom: 12 }}>
            <div role="status" style={{ background: "var(--success-soft)", border: "1px solid var(--success-line)", borderRadius: "var(--radius-card)", padding: "10px 14px", color: "var(--text-primary)", fontSize: "var(--text-13)" }}>
              {toast}
            </div>
          </div>
        ) : null}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 14 }}>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            <Input label="دوّر" placeholder="رقم تليفون العميل أو اسمه" value={draft} onChange={(value) => setDraft(value)} />
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <Tabs
            items={TABS.map((item) => ({ id: item.id, label: item.label, count: item.id === "all" ? rows.length : counts[item.id] ?? 0 }))}
            value={tab}
            onChange={(id) => setTab(id)}
          />
        </div>

        {loading ? (
          <div style={{ display: "grid", gap: 8 }}>
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} height={44} />
            ))}
          </div>
        ) : (
          <Table<ReturnRow>
            columns={[
              { key: "status", label: "الحالة", render: (row) => <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>{STATUS_LABEL[row.status] ?? "حالة غير معروفة"}</Badge> },
              {
                key: "order",
                label: "الأوردر",
                render: (row) => (
                  <span style={{ whiteSpace: "nowrap" }}>
                    {row.landing_orders?.order_no ? `#${row.landing_orders.order_no}` : "أوردر قديم"}
                  </span>
                ),
              },
              {
                key: "customer",
                label: "العميل",
                render: (row) => (
                  <span style={{ display: "grid", gap: 2 }}>
                    <span>{row.landing_orders?.name || "مش متسجل"}</span>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{row.landing_orders?.phone || "من غير رقم"}</span>
                  </span>
                ),
              },
              { key: "reason", label: "السبب", render: (row) => REASON_LABEL[row.reason] ?? "سبب تاني" },
              {
                key: "items",
                label: "اللي رجع",
                render: (row) => {
                  const items = row.store_return_items ?? [];
                  if (items.length === 0) return <span style={{ color: "var(--text-muted)" }}>مفيش أصناف مسجلة</span>;
                  return (
                    <span style={{ display: "grid", gap: 2 }}>
                      {items.slice(0, 2).map((item) => (
                        <span key={item.id}>
                          {/* A stored title can carry the quantity already («Night Cream 50 ml × 1») — it is
                              filled from the order's `bundle`, which is written as «name × qty» — so appending
                              the count printed it twice: «× 1 × 1», on the one screen where the merchant is
                              counting what came back. The title is stripped to the name, then the row's own
                              number is said once. Old rows are fixed by this too, without a migration. */}
                          {stripQuantity(item.title) || item.title} × {item.quantity}
                          {item.restock ? "" : " · مش راجع للمخزن"}
                        </span>
                      ))}
                      {items.length > 2 ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>+{items.length - 2} كمان</span> : null}
                    </span>
                  );
                },
              },
              { key: "amount", label: "المبلغ", align: "end", render: (row) => (row.amount === null ? <span style={{ color: "var(--text-muted)" }}>مش متحدد</span> : egp(row.amount)) },
              { key: "when", label: "اتطلب في", render: (row) => <span style={{ whiteSpace: "nowrap" }}>{stamp(row.requested_at)}</span> },
              {
                key: "action",
                label: "",
                align: "end",
                render: (row) => {
                  const next = NEXT_STEP[row.status];
                  if (!next) return <span style={{ color: "var(--text-muted)", fontSize: "var(--text-xs)" }}>خلص</span>;
                  return (
                    <Button
                      kind={next.status === "refunded" ? "destructive" : "secondary"}
                      size="sm"
                      disabled={readOnly}
                      why={readOnly ? write.why : undefined}
                      loading={busy === row.id}
                      onClick={() => {
                        if (next.status !== "refunded") {
                          void move(row);
                          return;
                        }
                        // The box opens with the return's own amount — the money this return is for.
                        // It used to open with the whole order's total, so one click on «أيوه» recorded
                        // 500 for a 200 return. A number is only pre-filled when it is the number that
                        // will be written.
                        setRefundAmount(row.amount === null ? "" : String(Math.round(row.amount)));
                        setRefundProblem(null);
                        setRefunding(row);
                      }}
                    >
                      {next.label}
                    </Button>
                  );
                },
              },
            ]}
            rows={rows}
            empty={
              <EmptyState
                title={search.trim() ? "مفيش مرتجع بالبحث ده" : tab === "all" ? "مفيش مرتجعات لسه" : "مفيش مرتجعات في الحالة دي"}
                description={
                  search.trim()
                    ? "جرّب رقم تليفون تاني، أو امسح البحث تشوف كل المرتجعات."
                    : "لما عميل يرجّع حاجة، سجّلها هنا: بتفضل في القايمة لحد ما تستلمها وترجّع الكمية للمخزون."
                }
                action={search.trim() ? <Button why={readOnly ? write.why : undefined} disabled={readOnly} kind="secondary" onClick={() => { setDraft(""); setSearch(""); }}>امسح البحث</Button> : <Button why={readOnly ? write.why : undefined} disabled={readOnly} onClick={() => setOpen(true)}>سجّل المرتجع</Button>}
              />
            }
          />
        )}

    <Modal
      open={refunding !== null}
      title="تسجيل رد المبلغ"
      onClose={() => setRefunding(null)}
      footer={
        <>
          <Button kind="secondary" onClick={() => setRefunding(null)}>إلغاء</Button>
          <Button
            kind="destructive"
            loading={busy !== null}
            disabled={readOnly || busy !== null}
            onClick={() => {
              const row = refunding;
              if (!row || busy !== null) return;
              const amount = Number(refundAmount.replace(/,/g, ""));
              if (!Number.isFinite(amount) || amount <= 0) {
                setRefundProblem("اكتب المبلغ اللي اترد فعلًا — صفر مش رد مبلغ.");
                return;
              }
              setRefundProblem(null);
              setRefunding(null);
              void move(row, roundMoney(amount));
            }}
          >
            أيوه، اترد المبلغ
          </Button>
        </>
      }
    >
      {refunding ? (
        <div style={{ display: "grid", gap: 8, fontSize: "var(--text-13)", lineHeight: 1.9 }}>
          <span>{`هنسجّل مبلغ اترد لصاحب الأوردر ${refunding.landing_orders?.order_no ?? ""} — إجمالي الأوردر ${refunding.landing_orders?.total === null || refunding.landing_orders?.total === undefined ? "مش متسجل" : egp(refunding.landing_orders.total)}.`}</span>
          <span style={{ color: "var(--text-muted)" }}>
            {refunding.amount === null
              ? "المرتجع ده مالوش مبلغ متسجل — اكتب اللي اترد فعلًا."
              : `المرتجع ده ${egp(refunding.amount)} من ${refunding.landing_orders?.total === null || refunding.landing_orders?.total === undefined ? "إجمالي مش متسجل" : egp(refunding.landing_orders.total)}.`}
          </span>
          <Input label="المبلغ اللي اترد" placeholder="مثال: 450" value={refundAmount} onChange={(value) => { setRefundAmount(value); setRefundProblem(null); }} help="بيتسجل على المرتجع، وتقدر تعدّله بعد كده من نفس الصف." />
          {refundProblem ? <span role="alert" style={{ color: "var(--error-line)", fontWeight: 700 }}>{refundProblem}</span> : null}
          <span style={{ color: "var(--text-muted)" }}>الخطوة دي مش بتحوّل فلوس بنفسها — هي بتسجّل إنك ردّيتها، فمتسجّلهاش غير بعد ما التحويل يتم فعلًا.</span>
        </div>
      ) : null}
    </Modal>

        <NewReturn
          open={open}
          onClose={() => setOpen(false)}
          onCreated={() => {
            setOpen(false);
            setToast("المرتجع اتسجل.");
            void load();
          }}
        />
      </Shell>
    </AuthGuard>
  );
}

/** سطر فاضي جاهز: مكان واحد للشكل اللي الفورم بيفتح بيه، ونسخة جديدة كل مرة. */
const emptyLine = () => ({ productId: "", variantId: "", title: "", quantity: 1, restock: true });

function NewReturn({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  // نفس القرار: المشاهد بيقرا بس — السبب مكتوب جنب الزرار.
  const write = useWrite();
  const readOnly = write.readOnly;
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<OrderHit[]>([]);
  const [picked, setPicked] = useState<OrderHit | null>(null);
  const [searching, setSearching] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [reason, setReason] = useState("other");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [lines, setLines] = useState<Array<{ productId: string; variantId: string; title: string; quantity: number; restock: boolean }>>([]);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The shop's last orders, listed before anything is typed. The box asks for a phone or an order
  // number, and a merchant opening a return is holding a parcel, not a phone: with only the search, the
  // one way to start a return was to already know a number, and the search itself needed three
  // characters — «#1» and «1» answered nothing, so the screen read as «مفيش طريقة تعمل مرتجع».
  const [recent, setRecent] = useState<OrderHit[]>([]);

  useEffect(() => {
    if (!open) return;
    // الفورم بيفتح بسطر واحد فاضي: فتحه بلا سطور خلى «سجّل المرتجع» مرفوض قبل ما التاجر يلمس حاجة،
    // وبعد أول مرتجع (اللي بيفضّي السطور) الشاشة كانت بتفتح فاضية تاني.
    setLines((current) => (current.length ? current : [emptyLine()]));
    void (async () => {
      try {
        const t = await token();
        const { supabase } = await import("@/lib/supabase");
        const { listWorkspaces, pickActive, chosenWorkspace } = await import("@/lib/workspaces/active");
        const opened = chosenWorkspace() ?? "";
        const res = await fetch(`/api/returns/catalog${opened ? `?workspace=${encodeURIComponent(opened)}` : ""}`, { headers: { authorization: `Bearer ${t}` } });
        const body = (await res.json().catch(() => ({}))) as { ok?: boolean; products?: Product[] };
        setProducts(body.products ?? []);
        // The last ten orders of the shop this screen is working on, so a return can start by picking one.
        const sb = supabase();
        const { rows: workspaces } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
        const workspaceId = pickActive(workspaces, chosenWorkspace()) ?? "";
        const read = await sb
          .from("landing_orders")
          .select("id,order_no,name,phone,total,bundle,status,created_at,product_id,variant_id,quantity")
          .eq("workspace_id", workspaceId)
          // المؤرشف مابيتعرضش في أي قايمة اختيار: أوردر متأرشف اتسحب من الشاشة عشان يخلص، ووجوده في
          // قايمة «سجّل مرتجع» بيرجّعه للشغل من غير ما حد يطلبه.
          .is("archived_at", null)
          .order("created_at", { ascending: false })
          .limit(10);
        setRecent((read.error ? [] : (read.data ?? [])) as OrderHit[]);
      } catch {
        // A shop with no catalogue yet can still record a return by typing the item's name.
        setProducts([]);
      }
    })();
  }, [open]);

  useEffect(() => {
    if (!open || picked) return;
    const typed = query.trim();
    if (typed.length < 3) {
      setHits([]);
      return;
    }
    const timer = setTimeout(() => {
      void (async () => {
        setSearching(true);
        try {
          const t = await token();
          const { chosenWorkspace } = await import("@/lib/workspaces/active");
          const opened = chosenWorkspace() ?? "";
          const res = await fetch(`/api/returns/orders?q=${encodeURIComponent(typed)}${opened ? `&workspace=${encodeURIComponent(opened)}` : ""}`, { headers: { authorization: `Bearer ${t}` } });
          const body = (await res.json().catch(() => ({}))) as { orders?: OrderHit[] };
          setHits(body.orders ?? []);
        } catch {
          setHits([]);
        } finally {
          setSearching(false);
        }
      })();
    }, 350);
    return () => clearTimeout(timer);
  }, [query, open, picked]);

  /** Take an order and fill the form from what it actually sold. */
  async function pickOrder(hit: OrderHit) {
    let items: NonNullable<OrderHit["items"]> = hit.items ?? [];
    if (!items.length) {
      // A cart order keeps its lines in `landing_order_items` and leaves the row's own product null.
      const { supabase } = await import("@/lib/supabase");
      try {
        const read = await supabase()
          .from("landing_order_items")
          .select("order_id,product_id,variant_id,name,qty")
          .eq("order_id", hit.id);
        items = (read.error ? [] : (read.data ?? [])) as NonNullable<OrderHit["items"]>;
      } catch (thrown) {
        // الضغط على أوردر بيفتح الفورم من سطوره. القراية اللي بترمي كانت بتسيب الشاشة على الأوردر
        // القديم من غير كلمة، فالمستخدم بيبعت مرتجع على أوردر تاني.
        setNote(`سطور الأوردر ماجاتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
        return;
      }
    }
    const withItems: OrderHit = { ...hit, items };
    setPicked(withItems);
    // Only what the order actually sold. A line with no product and no name is not a line: it made the
    // form open with one filled row and one blank one under it, and the blank one blocked the submit with
    // «فيه سطر من غير اسم صنف» before the merchant had touched anything.
    const filled = linesFromOrder({
      productId: withItems.product_id,
      variantId: withItems.variant_id,
      quantity: withItems.quantity,
      bundle: withItems.bundle,
      items,
    }).filter((line) => Boolean(line.productId || line.title.trim()));
    setLines(filled.length ? filled : [emptyLine()]);
  }

  async function submit() {
    // One press, one return. The guard is for the click already in flight: `disabled` covers the button,
    // and this covers the second press that landed before React repainted it. A duplicated POST is a
    // duplicated return document — the server refuses the second, but the request should not exist.
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const t = await token();
      const res = await fetch("/api/returns", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
        body: JSON.stringify({
          action: "create",
          orderId: picked?.id,
          reason,
          note,
          amount: amount.trim() ? Number(amount) : null,
          items: lines.map((line) => ({ productId: line.productId || null, variantId: line.variantId || null, title: line.title, quantity: line.quantity, restock: line.restock })),
        }),
        });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!res.ok || body.ok === false) throw new Error(body.message || "المرتجع ماتسجلش.");
      setPicked(null);
      setQuery("");
      setHits([]);
      setLines([]);
      setNote("");
      setAmount("");
      setReason("other");
      onCreated();
    } catch (caught) {
      setProblem(humanError(caught));
    } finally {
      setSaving(false);
    }
  }

  // Why the submit button is not available. Every reason is a sentence on screen, never a dead button.
  const soldUnits = picked
    ? soldLines(
        (picked.items ?? []).map((item) => ({ product_id: item.product_id, variant_id: item.variant_id, qty: item.qty })),
        { product_id: picked.product_id, variant_id: picked.variant_id, quantity: picked.quantity },
      ).reduce((sum, line) => sum + line.quantity, 0)
    : 0;
  const alreadyBack = picked?.returned_qty ?? 0;
  const fullyReturned = Boolean(picked) && soldUnits > 0 && alreadyBack >= soldUnits;
  const blocked = !picked
    ? "اختار الأوردر الأول — المرتجع بيتسجل على أوردر."
    : fullyReturned
      ? `الأوردر ده اترجع كله (${alreadyBack} من ${soldUnits}) — مفيش حاجة تتبقى ترجع.`
      : lines.length === 0
        ? "زوّد صنف واحد على الأقل: اختار أوردر ليه صفوف، أو دوس «زوّد صنف» واكتب الاسم."
        : lines.some((line) => !line.title.trim())
          ? "فيه سطر من غير اسم صنف — اكتب اسم الصنف عشان المرتجع يتسجل."
          : null;

  // Two dialogs on one screen: the refund confirmation, and the return form. They are siblings, so the
  // return needs the fragment — without it this file did not compile, and every build after the
  // confirmation was added failed on it.
  return (
    <>
    <Modal
      open={open}
      title="مرتجع جديد"
      onClose={onClose}
      footer={
        <div style={{ display: "grid", gap: 6, justifyItems: "end" }}>
          {/* A disabled button with no sentence beside it is the same fault as a silent refusal: the
              merchant sees a dead button and cannot tell what is missing. */}
          {blocked ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", textAlign: "end" }}>{blocked}</span> : null}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
            <Button kind="tertiary" onClick={onClose}>إلغاء</Button>
            <Button why={readOnly ? write.why : undefined} loading={saving} disabled={readOnly || Boolean(blocked)} onClick={() => void submit()}>سجّل المرتجع</Button>
          </div>
        </div>
      }
    >
      <div style={{ display: "grid", gap: 14 }}>
        {problem ? (
          <div role="alert" style={{ background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-card)", padding: "10px 12px", fontSize: "var(--text-13)" }}>
            {problem}
          </div>
        ) : null}

        {picked ? (
          <div style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: "10px 12px" }}>
            <span>
              <strong style={{ marginInlineEnd: 6 }}>✓ متختار</strong>
              {picked.order_no ? `أوردر #${picked.order_no}` : "أوردر قديم"} · {picked.name || "من غير اسم"} · {picked.phone || "من غير رقم"}{typeof picked.total === "number" ? ` · ${egp(roundMoney(picked.total))}` : ""}
            </span>
            <Button kind="tertiary" size="sm" onClick={() => { setPicked(null); setHits([]); }}>غيّر الأوردر</Button>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            <Input label="الأوردر" placeholder="رقم تليفون العميل أو رقم الأوردر" value={query} onChange={(value) => setQuery(value)} />
            {/* The last orders, before anything is typed: a merchant holding a parcel should be able to
                start from the list instead of remembering a phone number. */}
            {!picked && query.trim().length < 3 && recent.length ? (
              <div style={{ display: "grid", gap: 6 }}>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>آخر أوردرات المتجر — دوس على واحد يفتح المرتجع عليه، أو اكتب فوق للبحث.</span>
                {recent.map((row) => (
                  <button data-why={readOnly ? write.why : undefined} title={readOnly ? write.why : undefined} disabled={readOnly}
                    key={row.id}
                    type="button"
                    onClick={() => void pickOrder(row)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      textAlign: "start",
                      background: "var(--surface-sunken)",
                      border: "1px solid var(--border-hair)",
                      borderRadius: "var(--radius-card)",
                      padding: "9px 12px",
                      font: "inherit",
                      cursor: "pointer",
                    }}
                  >
                    <span>
                      {row.order_no ? `#${row.order_no}` : "أوردر قديم"} · {row.name || "من غير اسم"} · {row.phone || "من غير رقم"} · {stamp(row.created_at)}
                    </span>
                    <span style={{ fontSize: "var(--text-13)", fontWeight: 700, color: "var(--text-primary)" }}>
                      {row.total === null || row.total === undefined ? "مبلغ مش متسجل" : egp(row.total)}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
            {searching ? <Skeleton height={36} /> : null}
            {!searching && query.trim().length >= 3 && hits.length === 0 ? (
              <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش أوردر بالرقم ده. جرّب رقم تليفون العميل.</span>
            ) : null}
            {hits.map((hit) => (
              <button data-why={readOnly ? write.why : undefined} title={readOnly ? write.why : undefined} disabled={readOnly}
                key={hit.id}
                type="button"
                onClick={() => void pickOrder(hit)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  textAlign: "start",
                  background: "var(--surface-card)",
                  border: "1px dashed var(--border-strong, var(--border-hair))",
                  borderRadius: "var(--radius-card)",
                  padding: "9px 12px",
                  font: "inherit",
                  cursor: "pointer",
                }}
              >
                <span>
                  {hit.order_no ? `#${hit.order_no}` : "أوردر قديم"} · {hit.name || "من غير اسم"} · {hit.phone || "من غير رقم"} · {stamp(hit.created_at)}
                </span>
                {/* A result that looks like a filled field is a result the merchant cannot tell is a
                    button. This is the mark that says «this is the one you pick». */}
                <span style={{ flex: "0 0 auto", fontSize: "var(--text-xs)", fontWeight: 700, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                  اختار ←
                </span>
              </button>
            ))}
          </div>
        )}

        <Select
          label="سبب الإرجاع"
          value={reason}
          onChange={(value) => setReason(value)}
          options={Object.entries(REASON_LABEL).map(([value, label]) => ({ value, label }))}
        />

        <div style={{ display: "grid", gap: 10 }}>
          <strong style={{ fontSize: "var(--text-13)" }}>اللي رجع</strong>
          {lines.map((line, index) => (
            <div key={index} style={{ display: "grid", gap: 8, border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: 10 }}>
              <Select
                label="الصنف"
                value={line.productId}
                onChange={(value) => {
                  const product = products.find((item) => item.id === value);
                  setLines((current) => current.map((row, at) => (at === index ? { ...row, productId: value, variantId: "", title: product?.name ?? row.title } : row)));
                }}
                // الصنف بيخص **الأوردر**، مش كتالوج المتجر. أوردر من صفحة هبوط منتجه مش في الكتالوج،
                // وقايمة الكتالوج كانت بتخلي التاجر يختار أقرب صنف — فالمخزون يزيد لصنف ويقل لصنف تاني
                // والاتنين غلط. اختار أوردر الأول، والقايمة بتبقى بنوده؛ من غير أوردر بتبقى الكتالوج.
                options={[
                  { value: "", label: picked ? "من غير كارت — الاسم زي ما هو في الأوردر" : "اكتب الاسم تحت" },
                  ...(picked
                    ? (picked.items ?? [])
                        .filter((item) => Boolean(item.product_id))
                        .map((item) => ({ value: String(item.product_id), label: `${item.name ?? "صنف"} · اتباع ${item.qty}` }))
                    : products.map((product) => ({ value: product.id, label: product.name }))),
                ]}
              />
              {line.productId ? (
                <Select
                  label="الخيار"
                  value={line.variantId}
                  onChange={(value) => {
                    const product = products.find((item) => item.id === line.productId);
                    const variant = product?.variants.find((item) => item.id === value);
                    setLines((current) =>
                      current.map((row, at) => (at === index ? { ...row, variantId: value, title: variant ? `${product?.name} — ${variant.label}` : product?.name ?? row.title } : row)),
                    );
                  }}
                  options={[{ value: "", label: "من غير خيار" }, ...(products.find((item) => item.id === line.productId)?.variants ?? []).map((variant) => ({ value: variant.id, label: variant.stock === null ? variant.label : `${variant.label} · متبقي ${variant.stock}` }))]}
                />
              ) : (
                <Input label="اسم الصنف" value={line.title} onChange={(value) => setLines((current) => current.map((row, at) => (at === index ? { ...row, title: value } : row)))} />
              )}
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
                <div style={{ flex: "1 1 120px", minWidth: 0 }}>
                  <Input
                    label="الكمية"
                    type="number"
                    min={1}
                    max={999}
                    value={String(line.quantity)}
                    onChange={(value) => setLines((current) => current.map((row, at) => (at === index ? { ...row, quantity: Math.max(1, Number(value) || 1) } : row)))}
                  />
                </div>
                <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "var(--text-13)" }}>
                  <input type="checkbox" checked={line.restock} onChange={(event) => setLines((current) => current.map((row, at) => (at === index ? { ...row, restock: event.target.checked } : row)))} />
                  يرجع للمخزون
                </label>
                {/* The last row cannot be removed: pressing «شيل» on it left the form with nothing to
                    describe and the merchant with the typing gone. One row stays, and «زوّد صنف» adds more. */}
                <Button kind="tertiary" size="sm" disabled={readOnly || lines.length === 1} title={lines.length === 1 ? "سطر واحد على الأقل — زوّد صنف قبل ما تشيل" : undefined} onClick={() => setLines((current) => current.filter((_, at) => at !== index))}>شيل</Button>
              </div>
            </div>
          ))}
          <div>
            <Button why={readOnly ? write.why : undefined} disabled={readOnly} kind="secondary" size="sm" onClick={() => setLines((current) => [...current, emptyLine()])}>
              زوّد صنف
            </Button>
          </div>
        </div>

        <div style={{ display: "grid", gap: 10 }}>
          <Input label="المبلغ اللي هيرجع (اختياري)" placeholder="مثال: 450" value={amount} onChange={(value) => setAmount(value)} />
          <Textarea label="ملاحظة (اختياري)" rows={3} value={note} onChange={(value) => setNote(value)} />
        </div>
      </div>
    </Modal>
    </>
  );
}
