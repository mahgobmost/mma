"use client";
// المخزون: كل قطعة عند التاجر، وكل حركة حصلت عليها.
//
// الرقم لوحده مش كفاية: الشاشة بتعرض الكمية الحالية، وبتسمح بتعديل بسبب مكتوب (جرد/توريد/مرتجع)، وبتحت
// كل صف سجل الحركات اللي وصلت الرقم للي هو عليه. المنتج اللي مالوش كمية متتبَّعة مكتوب عليه «غير متتبَّع»
// مش «٠» — الاتنين مش نفس الحاجة.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Skeleton } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type ProductRow = { id: string; name: string; stock: number | null; low_stock_at: number | null; active: boolean };
type VariantRow = { id: string; product_id: string; label: string; stock: number | null };
type MoveRow = { id: string; variant_id: string | null; delta: number; reason: string; created_at: string };

const REASON_LABEL: Record<string, string> = {
  order: "بيع",
  restock: "توريد",
  adjust: "جرد/تعديل",
  return: "مرتجع",
  cancel: "إلغاء أوردر",
  oversold: "بيع زيادة عن المتاح",
};

export default function InventoryPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [moves, setMoves] = useState<MoveRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("adjust");
  const [busy, setBusy] = useState(false);
  const [onlyLow, setOnlyLow] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const [p, v, m] = await Promise.all([
      sb.from("store_products").select("id,name,stock,low_stock_at,active").order("name").limit(300),
      sb.from("store_variants").select("id,product_id,label,stock").order("position").limit(500),
      sb.from("stock_movements").select("id,variant_id,delta,reason,created_at").order("created_at", { ascending: false }).limit(60),
    ]);
    const first = p.error ?? v.error ?? m.error;
    if (first) {
      setError(humanError(first));
      setState("error");
      return;
    }
    setProducts((p.data ?? []) as ProductRow[]);
    setVariants((v.data ?? []) as VariantRow[]);
    setMoves((m.data ?? []) as MoveRow[]);
    setState("ready");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => {
    const byProduct = new Map<string, VariantRow[]>();
    for (const variant of variants) {
      const list = byProduct.get(variant.product_id) ?? [];
      list.push(variant);
      byProduct.set(variant.product_id, list);
    }
    return products.map((product) => {
      const options = byProduct.get(product.id) ?? [];
      const tracked = options.length ? options.every((option) => option.stock !== null) : product.stock !== null;
      const total = options.length
        ? options.reduce((sum, option) => sum + (option.stock ?? 0), 0)
        : product.stock ?? 0;
      const threshold = product.low_stock_at ?? 0;
      return { product, options, tracked, total, low: tracked && threshold > 0 && total <= threshold };
    });
  }, [products, variants]);

  const shown = onlyLow ? rows.filter((row) => row.low) : rows;
  const trackedCount = rows.filter((row) => row.tracked).length;
  const lowCount = rows.filter((row) => row.low).length;

  const adjust = async (productId: string, variantId: string | null) => {
    const value = Math.round(Number(delta));
    if (!Number.isFinite(value) || value === 0) {
      setNote({ tone: "error", text: "اكتب رقم مش صفر (مثال: ‎+5 أو ‎-3)." });
      return;
    }
    setBusy(true);
    setNote(null);
    const session = await supabase().auth.getSession();
    const token = session.data.session?.access_token ?? "";
    if (!token) {
      setNote({ tone: "error", text: "الجلسة انتهت — سجّلي دخول تاني." });
      setBusy(false);
      return;
    }
    const response = await fetch("/api/inventory/adjust", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ productId, variantId, delta: value, reason }),
    });
    const data = (await response.json()) as { ok?: boolean; message?: string; oldStock?: number | null; newStock?: number };
    setBusy(false);
    if (!response.ok || data.ok !== true) {
      setNote({ tone: "error", text: data.message ?? humanWriteError({ message: "التعديل اترفض." }) });
      return;
    }
    // The two numbers come back from the function itself: the count before and after, not a guess made by
    // adding the difference to whatever the screen last read.
    setNote({
      tone: "success",
      text:
        typeof data.newStock === "number"
          ? `الستوك بقى ${data.newStock} بدل ${data.oldStock ?? "—"}، والحركة اتسجلت في الدفتر.`
          : "الكمية اتعدلت والحركة اتسجلت.",
    });
    setEditing(null);
    setDelta("");
    void load();
  };

  return (
    <Shell title="المخزون">
      <PageHeader
        eyebrow="المنتجات"
        title="المخزون"
        description="الكمية اللي عندك من كل منتج وخيار، وحركة كل قطعة. التعديل بيكتب سبب، والسجل بيحفظه."
      />
      {state === "loading" ? <Skeleton height={260} /> : null}
      {state === "error" ? (
        <Card>
          <EmptyState art="generic" title="مقدرناش نقرا المخزون" description={error ?? undefined} />
        </Card>
      ) : null}
      {state === "ready" ? (
        rows.length === 0 ? (
          <Card>
            <EmptyState
              art="generic"
              title="مفيش منتجات لسه"
              description="المخزون بيتحسب من المنتجات نفسها. أول ما تضيفي منتج، هتلاقي صفه هنا."
              action={
                <Link href="/products/" prefetch={false} style={{ display: "inline-flex", alignItems: "center", minHeight: 40, padding: "0 18px", borderRadius: 10, border: "1px solid var(--border-default)", color: "var(--text-primary)", textDecoration: "none", fontSize: 13, fontWeight: 600 }}>
                  افتحي المنتجات
                </Link>
              }
            />
          </Card>
        ) : (
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            {note ? (
              <p style={{ margin: 0, fontSize: "var(--text-13)", color: note.tone === "error" ? "var(--danger-text, #b42318)" : "var(--text-secondary)" }}>{note.text}</p>
            ) : null}
            <Card
              title={`${trackedCount} منتج متتبَّع · ${lowCount} تحت الحد`}
              description="«غير متتبَّع» يعني إنك مش بتعدّي المنتج ده، فبيبيع من غير خصم. تقدر تحدد كمية له من صفحة المنتج."
            >
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
                <Button kind={onlyLow ? "primary" : "tertiary"} size="sm" onClick={() => setOnlyLow((was) => !was)}>
                  {onlyLow ? "عرض الكل" : "اللي تحت الحد بس"}
                </Button>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                  التعديل بيتحفظ على القاعدة، والحركة بتتسجل بسببها.
                </span>
              </div>
              <div style={{ display: "grid", gap: 2 }}>
                {shown.map(({ product, options, tracked, total, low }) => (
                  <div key={product.id} style={{ display: "grid", gap: 6, padding: "10px 0", borderTop: "1px solid var(--border-hair)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{product.name}</strong>
                      {!product.active ? <Badge tone="neutral">موقوف</Badge> : null}
                      {low ? <Badge tone="warning">تحت الحد</Badge> : null}
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                        {tracked ? `${total} في المخزن` : "غير متتبَّع"}
                      </span>
                      <button
                        type="button"
                        onClick={() => { setEditing(editing === product.id ? null : product.id); setDelta(""); }}
                        style={{ marginInlineStart: "auto", minHeight: 32, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-secondary)", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
                      >
                        {editing === product.id ? "إلغاء" : "عدّلي الكمية"}
                      </button>
                    </div>
                    {options.length ? (
                      <div style={{ display: "grid", gap: 4, paddingInlineStart: 12 }}>
                        {options.map((option) => (
                          <div key={option.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)", minWidth: 120 }}>{option.label}</span>
                            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                              {option.stock === null ? "غير متتبَّع" : `${option.stock} في المخزن`}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {editing === product.id ? (
                      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) auto", alignItems: "end", paddingTop: 6 }}>
                        <Input label="الفرق" value={delta} onChange={setDelta} placeholder="+5 أو -3" help="بالسالب للخصم، بالموجب للتوريد." />
                        <label style={{ display: "grid", gap: 4 }}>
                          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>السبب</span>
                          <select value={reason} onChange={(event) => setReason(event.target.value)} style={{ minHeight: 38, borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", padding: "0 10px", fontSize: 13 }}>
                            <option value="adjust">جرد/تعديل</option>
                            <option value="restock">توريد</option>
                            <option value="return">مرتجع</option>
                          </select>
                        </label>
                        <Button onClick={() => void adjust(product.id, null)} disabled={busy}>سجّلي</Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>

            <Card
              title="آخر الحركات"
              description="آخر 60 حركة على المخزون: كل واحدة بسببها. أوردرات صفحة اللاندنج مش بتخصم من مخزون المتجر — الصفحة مش مربوطة بمنتج في الكتالوج، فالبيع اللي جاي منها مش بيظهر هنا."
            >
              {moves.length === 0 ? (
                <EmptyState art="generic" title="مفيش حركات لسه" description="أول بيع أو تعديل هيسجّل حركة هنا." />
              ) : (
                <div style={{ display: "grid", gap: 4 }}>
                  {moves.map((move) => (
                    <div key={move.id} style={{ display: "flex", gap: 10, fontSize: "var(--text-xs)", color: "var(--text-secondary)", padding: "6px 0", borderTop: "1px solid var(--border-hair)" }}>
                      <span style={{ fontVariantNumeric: "tabular-nums", minWidth: 48, color: move.delta < 0 ? "var(--danger-text, #b42318)" : "var(--text-primary)", fontWeight: 700 }}>
                        {move.delta > 0 ? `+${move.delta}` : move.delta}
                      </span>
                      <span>{REASON_LABEL[move.reason] ?? move.reason}</span>
                      <span style={{ marginInlineStart: "auto", color: "var(--text-muted)" }}>{new Date(move.created_at).toLocaleDateString("ar-EG-u-nu-latn")}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )
      ) : null}
    </Shell>
  );
}
