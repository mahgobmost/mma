"use client";
// أوامر الشراء: اللي التاجر طلبه من المورد، واللي وصل منه.
//
// المخزون بيقول «كام واحدة عندي». الشاشة دي بتقول «كام واحدة جاية، وبكام» — والاستلام مش تعديل رقم في
// الشاشة: الدالة `purchase_order_receive` بتزود الكمية، بتكتب سطر في `stock_movements`، وبتحوّل حالة الطلب
// في نفس الاستدعاء. طلب اتستلم مرة مينفعش يتستلم تاني، عشان الرف مايتضاعفش.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Button, EmptyState, Input, Modal, PageHeader, Select, Skeleton, Table, Tabs, Textarea } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { egp } from "@/lib/store/money";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { Confirm } from "@/components/ui/confirm";
import { poTotal, poTotalLabel } from "./total";

type PoItem = { id: string; product_id: string; variant_id: string | null; quantity: number; unit_cost: number | null };
type Po = {
  id: string;
  supplier: string;
  status: string;
  expected_at: string | null;
  notes: string | null;
  created_at: string;
  received_at: string | null;
  purchase_order_items: PoItem[] | null;
};
type Product = { id: string; name: string; variants: Array<{ id: string; label: string }> };

const STATUS_LABEL: Record<string, string> = {
  draft: "مسودة",
  ordered: "اتطلب من المورد",
  received: "وصل المخزن",
  cancelled: "ملغي",
};
const STATUS_TONE: Record<string, "neutral" | "info" | "success" | "error"> = {
  draft: "neutral",
  ordered: "info",
  received: "success",
  cancelled: "error",
};
const TABS = [
  { id: "all", label: "الكل" },
  { id: "draft", label: "مسودة" },
  { id: "ordered", label: "في الطريق" },
  { id: "received", label: "وصل" },
  { id: "cancelled", label: "ملغي" },
];

function day(value: string | null): string {
  if (!value) return "مش متحدد";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "مش متحدد";
  return date.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
}

/** The order's own arithmetic, from the one place that knows what an unpriced line is worth. */
function totalLabel(po: Po): string {
  return poTotalLabel(po.purchase_order_items ?? [], egp);
}

function countOf(po: Po): number {
  return (po.purchase_order_items ?? []).reduce((sum, line) => sum + Number(line.quantity), 0);
}

export default function PurchasesPage() {
  const [pos, setPos] = useState<Po[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [tab, setTab] = useState("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // The purchase order waiting for a confirmation.
  const [pending, setPending] = useState<Po | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const sb = supabase();
    // The shop the person has open: purchase orders and the catalogue are rows per workspace, and both
    // reads were unfiltered — a merchant with two shops read one list of orders costing money in the
    // other one.
    const shop = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    const shopId = shop.id ?? "";
    const [orders, catalogue] = await Promise.all([
      sb
        .from("purchase_orders")
        .select("id,supplier,status,expected_at,notes,created_at,received_at,purchase_order_items(id,product_id,variant_id,quantity,unit_cost)")
        .eq("workspace_id", shopId)
        .order("created_at", { ascending: false })
        .limit(200),
      sb.from("store_products").select("id,name,store_variants(id,label)").eq("workspace_id", shopId).is("deleted_at", null).eq("active", true).order("name").limit(300),
    ]);
    const first = orders.error ?? catalogue.error;
    if (first) {
      setError(humanError(first));
      setLoading(false);
      return;
    }
    setPos((orders.data ?? []) as Po[]);
    setProducts(
      ((catalogue.data ?? []) as Array<{ id: string; name: string; store_variants: Array<{ id: string; label: string }> | null }>).map((product) => ({
        id: product.id,
        name: product.name,
        variants: product.store_variants ?? [],
      })),
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => (tab === "all" ? pos : pos.filter((po) => po.status === tab)), [pos, tab]);
  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const po of pos) map[po.status] = (map[po.status] ?? 0) + 1;
    return map;
  }, [pos]);
  const onTheWay = pos.filter((po) => po.status === "ordered").length;

  async function act(po: Po, action: "ordered" | "cancelled" | "receive") {
    setBusy(po.id);
    setError(null);
    setNote(null);
    const sb = supabase();
    try {
      if (action === "receive") {
        const { error: failure } = await sb.rpc("purchase_order_receive", { p_po: po.id });
        if (failure) {
          const message = failure.message.includes("already_received")
            ? "الطلب ده اتستلم قبل كده — الكمية اتزودت مرة واحدة بس."
            : failure.message.includes("cancelled")
              ? "الطلب ده ملغي، مينفعش يتستلم."
              : failure.message.includes("not_allowed")
                ? "مش من حقك تستلم الطلب ده."
                : failure.message;
          throw new Error(message);
        }
        setNote(`اتسجل وصول ${countOf(po)} قطعة، ورجعت للمخزون.`);
      } else {
        // A write that matched no row answers with no error and no data. Without this check the screen
        // said «الطلب بقى في الطريق» over a row that never moved — the row is what has to come back.
        const { data: wrote, error: failure } = await sb
          .from("purchase_orders")
          .update({ status: action })
          .eq("id", po.id)
          .select("id,status");
        if (failure) throw new Error(humanWriteError(failure));
        if (!wrote || wrote.length === 0) {
          throw new Error("الطلب مااتغيرش — يمكن مش من حقك تعدّله، أو اتشال من مكان تاني. حدّث الصفحة وجرّب تاني.");
        }
        setNote(action === "ordered" ? "الطلب بقى «في الطريق»." : "الطلب اتلغى.");
      }
      await load();
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setBusy(null);
    }
  }

  /**
   * Removing an order that was typed by mistake. Only the ones that never touched stock: a received
   * order moved pieces onto the shelf, and deleting the paper would leave those movements without the
   * document that explains them.
   */
  async function remove(po: Po) {
    setBusy(po.id);
    setError(null);
    setNote(null);
    try {
      if (po.status === "received") {
        throw new Error("الأمر ده اتستلم والمخزون اتحرك بسببه — مينفعش يتمسح. سيب أثر الاستلام.");
      }
      const { data: gone, error: failure } = await supabase().from("purchase_orders").delete().eq("id", po.id).select("id");
      if (failure) throw new Error(humanWriteError(failure));
      // `select` says what the delete actually took. An empty answer is a delete that removed nothing,
      // and «اتشال» over a row that is still there is the screen lying about the database.
      if (!gone || gone.length === 0) {
        throw new Error("أمر الشراء متمسحش — يمكن مش من حقك تمسحه، أو اتشال قبل كده. حدّث الصفحة.");
      }
      setNote("أمر الشراء اتشال.");
      await load();
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <AuthGuard>
      <Shell title="أوامر الشراء">
        <PageHeader
          title="أوامر الشراء"
          description="اللي طلبته من المورد: الأصناف والكميات وسعر القطعة. لما تستلم، الكمية بترجع للمخزون بسطر في سجل الحركة."
          actions={<Button onClick={() => setOpen(true)}>أمر شراء جديد</Button>}
        />

        {error ? (
          <div role="alert" style={{ marginBottom: 12, background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-card)", padding: "10px 14px", fontSize: "var(--text-13)" }}>
            {error}{" "}
            <button type="button" onClick={() => void load()} style={{ background: "none", border: 0, color: "var(--accent-text)", cursor: "pointer", font: "inherit", textDecoration: "underline" }}>
              جرّب تاني
            </button>
          </div>
        ) : null}

        {note ? (
          <div role="status" style={{ marginBottom: 12, background: "var(--success-soft)", border: "1px solid var(--success-line)", borderRadius: "var(--radius-card)", padding: "10px 14px", fontSize: "var(--text-13)" }}>
            {note}
          </div>
        ) : null}

        <div style={{ marginBottom: 14 }}>
          <Tabs
            items={TABS.map((item) => ({ id: item.id, label: item.label, count: item.id === "all" ? pos.length : counts[item.id] ?? 0 }))}
            value={tab}
            onChange={(id) => setTab(id)}
          />
        </div>

        {loading ? (
          <div style={{ display: "grid", gap: 8 }}>
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} height={44} />
            ))}
          </div>
        ) : (
          <Table<Po>
            columns={[
              { key: "supplier", label: "المورد", render: (po) => po.supplier },
              { key: "status", label: "الحالة", render: (po) => <Badge tone={STATUS_TONE[po.status] ?? "neutral"}>{STATUS_LABEL[po.status] ?? "حالة غير معروفة"}</Badge> },
              { key: "expected", label: "المتوقع", render: (po) => <span style={{ whiteSpace: "nowrap" }}>{po.status === "received" ? day(po.received_at) : day(po.expected_at)}</span> },
              {
                key: "lines",
                label: "الأصناف",
                render: (po) => {
                  const lines = po.purchase_order_items ?? [];
                  if (lines.length === 0) return <span style={{ color: "var(--text-muted)" }}>مفيش أصناف</span>;
                  return <span>{`${lines.length} صنف · ${countOf(po)} قطعة`}</span>;
                },
              },
              { key: "total", label: "التكلفة", align: "end", render: (po) => totalLabel(po) },
              { key: "created", label: "اتعمل في", render: (po) => <span style={{ whiteSpace: "nowrap" }}>{day(po.created_at)}</span> },
              {
                key: "action",
                label: "",
                align: "end",
                render: (po) => {
                  if (po.status === "received") return <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>وصل</span>;
                  if (po.status === "cancelled") return <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>ملغي</span>;
                  return (
                    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                      {po.status === "draft" ? (
                        <Button kind="secondary" size="sm" loading={busy === po.id} onClick={() => void act(po, "ordered")}>اتطلب</Button>
                      ) : null}
                      <Button size="sm" loading={busy === po.id} onClick={() => void act(po, "receive")}>استلمت</Button>
                      <Button kind="tertiary" size="sm" loading={busy === po.id} onClick={() => void act(po, "cancelled")}>إلغاء</Button>
                      {/* An order typed by mistake had no way out: it could be cancelled but never removed,
                          and a cancelled order still sits in the list. Deleting is for the ones that never
                          touched stock — a received order moved it, and its movements stay. */}
                      <Button
                        kind="tertiary"
                        size="sm"
                        loading={busy === po.id}
                        onClick={() => setPending(po)}
                      >
                        امسح
                      </Button>
                    </span>
                  );
                },
              },
            ]}
            rows={shown}
            empty={
              <EmptyState
                title={tab === "all" ? "مفيش أوامر شراء لسه" : "مفيش أوامر في الحالة دي"}
                description="سجّل اللي طلبته من المورد: الصنف والكمية وسعر القطعة. لما يوصل، اضغط «استلمت» والكمية ترجع للمخزون لوحدها."
                action={<Button onClick={() => setOpen(true)}>أمر شراء جديد</Button>}
              />
            }
          />
        )}

        <p style={{ margin: "12px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
          {onTheWay === 0 ? "مفيش أوامر في الطريق دلوقتي." : `${onTheWay} أمر في الطريق — لسه ما وصلش.`}
        </p>

        <NewOrder
          open={open}
          products={products}
          onClose={() => setOpen(false)}
          onCreated={() => {
            setOpen(false);
            setNote("أمر الشراء اتسجل.");
            void load();
          }}
        />
        <Confirm
          open={pending !== null}
          title="مسح أمر الشراء"
          body={`«${pending?.supplier ?? ""}» هيتشال من القايمة نهائيًا. أمر اتستلم مابيتشالش — سجله في المخزون بيفضل.`}
          busy={busy !== null}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const target = pending;
            setPending(null);
            if (target) void remove(target);
          }}
        />
      </Shell>
    </AuthGuard>
  );
}

function NewOrder({ open, products, onClose, onCreated }: { open: boolean; products: Product[]; onClose: () => void; onCreated: () => void }) {
  const [supplier, setSupplier] = useState("");
  const [expected, setExpected] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Array<{ productId: string; variantId: string; quantity: string; unitCost: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSupplier("");
    setExpected("");
    setNotes("");
    setLines([{ productId: "", variantId: "", quantity: "1", unitCost: "" }]);
    setProblem(null);
  }, [open]);

  // The dialog's running total, from the one function that knows what a line with no cost or a wrong
  // number is worth: a negative quantity used to print «-600 ج.م» in a money column.
  const running = poTotal(lines.map((line) => ({ quantity: Number(line.quantity), unit_cost: line.unitCost.trim() === "" ? null : Number(line.unitCost) })));
  const runningLabel =
    running.invalid > 0
      ? "فيه قيمة غلط — الكمية والسعر لازم يكونوا صفر أو أكتر"
      : running.missing > 0
        ? `${egp(running.total)} + ${running.missing} ${running.missing === 1 ? "سطر" : "سطور"} من غير تكلفة`
        : egp(running.total);

  async function submit() {
    // A second click while the first is still writing made two purchase orders — twenty lines for one
    // delivery. The button is disabled below, and this line is the guard for the click already in flight.
    if (saving) return;
    setProblem(null);
    if (!supplier.trim()) {
      setProblem("اكتب اسم المورد.");
      return;
    }
    const filled = lines.filter((line) => line.productId);
    if (filled.length === 0) {
      setProblem("زوّد صنف واحد على الأقل بكمية.");
      return;
    }
    // A line that is filled in and wrong stops the save. It used to be filtered out silently (`quantity > 0`),
    // so the merchant typed a line, the order was written without it, and the screen said «اتسجل» — and a
    // negative cost passed this check and was sent to a column whose check refuses it, which came back as a
    // server error over a form that could have said which box was wrong.
    const wrong = filled.find((line) => {
      const quantity = Number(line.quantity);
      const cost = Number(line.unitCost);
      return line.quantity.trim() === "" || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(cost) || cost < 0;
    });
    if (wrong) {
      const quantity = Number(wrong.quantity);
      if (wrong.quantity.trim() === "" || !Number.isFinite(quantity) || quantity <= 0) {
        setProblem("فيه سطر بكمية فاضية أو صفر — اكتب كمية أكبر من صفر، أو شيل السطر.");
        return;
      }
      setProblem("فيه سطر بسعر سالب أو مش رقم — السعر لازم يكون صفر أو أكتر.");
      return;
    }
    if (filled.some((line) => line.unitCost.trim() === "")) {
      setProblem("سعر القطعة مطلوب لكل صنف — التكلفة اللي مش مكتوبة مش صفر.");
      return;
    }
    const clean = filled;

    setSaving(true);
    const sb = supabase();
    try {
      // The same shop the list above reads. «أول صف عضوية» is whichever row the database returned first:
      // with two shops the order was written into the other one, and the list — now scoped to the open
      // shop — would have made it disappear the moment it was saved.
      const shop = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
      const workspaceId = shop.id ?? "";
      if (!workspaceId) throw new Error(shop.error ?? "مفيش مساحة عمل على الحساب ده.");

      const created = await sb
        .from("purchase_orders")
        .insert({ workspace_id: workspaceId, supplier: supplier.trim(), expected_at: expected || null, notes: notes.trim() || null })
        .select("id")
        .single();
      if (created.error || !created.data) throw new Error(humanWriteError(created.error ?? { message: "" }));

      const id = (created.data as { id: string }).id;
      const items = await sb
        .from("purchase_order_items")
        .insert(
          clean.map((line) => ({
            purchase_order_id: id,
            product_id: line.productId,
            variant_id: line.variantId || null,
            quantity: Math.max(1, Math.floor(Number(line.quantity))),
            unit_cost: Number(line.unitCost),
          })),
        )
        // Read back: a refused insert answers with no error and no row, and the document would stand
        // with nothing in it — a purchase order that says the stock arrived and cannot say what.
        .select("id");
      const wroteItems = ((items.data ?? []) as unknown[]).length;
      if (items.error || wroteItems !== clean.length) {
        // An order with no lines is a document that says nothing arrived. It is removed rather than kept,
        // and the removal is read back too: a row left behind is worse than a refusal.
        const removed = await sb.from("purchase_orders").delete().eq("id", id).select("id");
        if (removed.error || !((removed.data ?? []) as unknown[]).length) {
          console.error("purchases: order row left behind after its lines failed", { id, wroteItems, wanted: clean.length });
        }
        throw new Error(
          items.error
            ? humanWriteError(items.error)
            : `الطلب ماتسجلش: ${wroteItems} من ${clean.length} سطر وصلوا.`,
        );
      }
      onCreated();
    } catch (caught) {
      setProblem(humanError(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title="أمر شراء جديد"
      onClose={onClose}
      footer={
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <Button kind="tertiary" onClick={onClose}>إلغاء</Button>
          <Button loading={saving} disabled={saving} onClick={() => void submit()}>سجّل الأمر</Button>
        </div>
      }
    >
      <div style={{ display: "grid", gap: 14 }}>
        {problem ? (
          <div role="alert" style={{ background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-card)", padding: "10px 12px", fontSize: "var(--text-13)" }}>
            {problem}
          </div>
        ) : null}

        <Input label="المورد" value={supplier} onChange={setSupplier} placeholder="اسم المحل أو المورد" />
        <Input label="متوقع يوصل (اختياري)" type="date" value={expected} onChange={setExpected} />
        <Textarea label="ملاحظات (اختياري)" rows={2} value={notes} onChange={setNotes} />

        <div style={{ display: "grid", gap: 10 }}>
          <strong style={{ fontSize: "var(--text-13)" }}>الأصناف</strong>
          {lines.map((line, index) => {
            const product = products.find((item) => item.id === line.productId);
            return (
              <div key={index} style={{ display: "grid", gap: 8, border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: 10 }}>
                <Select
                  label="الصنف"
                  value={line.productId}
                  onChange={(value) => setLines((current) => current.map((row, at) => (at === index ? { ...row, productId: value, variantId: "" } : row)))}
                  options={[{ value: "", label: "اختار صنف" }, ...products.map((item) => ({ value: item.id, label: item.name }))]}
                />
                {product && product.variants.length > 0 ? (
                  <Select
                    label="الخيار"
                    value={line.variantId}
                    onChange={(value) => setLines((current) => current.map((row, at) => (at === index ? { ...row, variantId: value } : row)))}
                    options={[{ value: "", label: "من غير خيار" }, ...product.variants.map((variant) => ({ value: variant.id, label: variant.label }))]}
                  />
                ) : null}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
                  <div style={{ flex: "1 1 100px", minWidth: 0 }}>
                    <Input label="الكمية" value={line.quantity} onChange={(value) => setLines((current) => current.map((row, at) => (at === index ? { ...row, quantity: value } : row)))} inputMode="numeric" />
                  </div>
                  <div style={{ flex: "1 1 120px", minWidth: 0 }}>
                    <Input label="سعر القطعة" value={line.unitCost} onChange={(value) => setLines((current) => current.map((row, at) => (at === index ? { ...row, unitCost: value } : row)))} inputMode="numeric" placeholder="مثال: 120" />
                  </div>
                  <Button kind="tertiary" size="sm" onClick={() => setLines((current) => current.filter((_, at) => at !== index))}>شيل</Button>
                </div>
              </div>
            );
          })}
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <Button kind="secondary" size="sm" onClick={() => setLines((current) => [...current, { productId: "", variantId: "", quantity: "1", unitCost: "" }])}>
              زوّد صنف
            </Button>
            <span style={{ fontSize: "var(--text-13)", color: running.invalid > 0 ? "var(--error-line)" : "var(--text-muted)" }}>
              {`التكلفة: ${runningLabel}`}
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
