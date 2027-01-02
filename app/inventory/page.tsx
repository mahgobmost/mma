"use client";
// المخزون: كل قطعة عند التاجر، وكل حركة حصلت عليها.
//
// الرقم لوحده مش كفاية: الشاشة بتعرض الكمية الحالية، وبتسمح بتعديل بسبب مكتوب (جرد/توريد/مرتجع)، وبتحت
// كل صف سجل الحركات اللي وصلت الرقم للي هو عليه. المنتج اللي مالوش كمية متتبَّعة مكتوب عليه «غير متتبَّع»
// مش «٠» — الاتنين مش نفس الحاجة.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { movementReason } from "../../lib/inventory/reasons";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, EmptyState, ErrorLine, Input, PageHeader, Select, Skeleton } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { stockLevels } from "./levels";
import { readAllCursorRows } from "@/lib/db/cursor";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { useTeamRole } from "@/lib/auth/role";

type ProductRow = { id: string; name: string; stock: number | null; low_stock_at: number | null; active: boolean };
type VariantRow = { id: string; product_id: string; label: string; stock: number | null; position?: number | null };
// `product_id` جزء من الحركة نفسها (ميجريشن 0116): من غيره الصف بيقول «‑٣» من غير ما يقول من أنهي منتج،
// والتاجر بيدوّر على الحركة في القايمة بدل ما يقراها.
type MoveRow = { id: string; product_id: string | null; variant_id: string | null; delta: number; reason: string; created_at: string };


export default function InventoryPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [moves, setMoves] = useState<MoveRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  // Which level is open for a change: a product id with no variant, or a variant id. One at a time, so
  // the box she types in belongs to the number printed beside it.
  const [editing, setEditing] = useState<string | null>(null);
  const [delta, setDelta] = useState("");
  // سبب الرفض جانب الحقل نفسه، مش في بانر فوق الصفحة: المستخدم داس «سجّلي» وواقف عند الخانة.
  const [deltaError, setDeltaError] = useState<string | null>(null);
  // قفل أثناء الطلب: `/api/inventory/adjust` كان بيتنادى مرتين لضغطة واحدة (ردّين 200 متطابقين).
  // أي عملية مش idempotent كانت هتتكرر — القفل بيمنع الإرسال التاني مهما كان سببه.
  const inFlight = useRef(false);
  const [reason, setReason] = useState("adjust");
  const [busy, setBusy] = useState(false);
  const [onlyLow, setOnlyLow] = useState(false);
  // فلتر الحركات: منتج واحد بس، وعدد صفوف بيتزيد بزرار. «آخر ٦٠» رقم في الكود كان بيتقري كأنه كل
  // التاريخ — وحركة قديمة مش ظاهرة معناها إن الرقم الحالي مالوش تفسير.
  const [moveFilter, setMoveFilter] = useState("");
  const [moveLimit, setMoveLimit] = useState(60);
  // The lists came back as a prefix, not as the table. With one option missing, its product looks like a
  // product without options, and the box on the product's own number is the one that sells stock the shop
  // does not have. The screen says so and closes the edit instead of guessing.
  const [partial, setPartial] = useState(false);
  // The workspace the counts belong to, and whether this person may change them. The database refuses a
  // viewer's adjustment (`is_workspace_editor`), so the button must not offer it: a press that answers with
  // a 403 and no sentence is a button that looks broken.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const { canEdit, loading: roleLoading } = useTeamRole(workspaceId);

  const load = useCallback(async () => {
    const sb = supabase();
    // The shop being counted, from the cookie the person picked — never the first row RLS handed back. A
    // person in two shops would otherwise count one shop's stock against the other shop's products.
    const workspaces = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    if (workspaces.error) {
      setError(humanError({ message: workspaces.error }));
      setState("error");
      return;
    }
    const ws = pickActive(workspaces.rows, chosenWorkspace());
    setWorkspaceId(ws);
    if (!ws) {
      setError("مفيش متجر على حسابك لسه — اعمله من «الثيمات» بزرار «اعملي متجرك»، وبعدها الكميات بتتحسب هنا.");
      setState("error");
      return;
    }
    const [p, v, m] = await Promise.all([
      // بموجة: صفحة واحدة ورا التانية = رحلة كاملة للقاعدة لكل صفحة، والشاشة كانت بتاخد ١١.٥ ثانية.
      // وبمفتاح: `range(from, to)` كان بيعدّي الصفوف اللي قبله، فمنتج بيتزوّد أو بيتشال وسط القراية
      // بيخلي منتج يتكرر ومنتج يضيع — والمخزون اللي بيتحسب على قايمة ناقصة بيبقى رقم غلط على شاشة فلوس.
      readAllCursorRows<ProductRow>({
        column: "name",
        direction: "asc",
        pageSize: 1000,
        maxPages: 100,
        fetch: (after, take) => {
          let page = sb
            .from("store_products")
            .select("id,name,stock,low_stock_at,active")
            .is("deleted_at", null)
            .eq("workspace_id", ws)
            .order("name")
            .order("id");
          if (after) page = page.or(after);
          return page.limit(take);
        },
      }),
      readAllCursorRows<VariantRow>({
        // الخيارات بمفتاح الـ`id`: `position` مش فريد وبيقبل الفراغ، والتعادل عليه بيسيب صفوف برّه.
        column: "id",
        direction: "asc",
        pageSize: 1000,
        maxPages: 100,
        fetch: (after, take) => {
          let page = sb.from("store_variants").select("id,product_id,label,stock,position").eq("workspace_id", ws).order("id");
          if (after) page = page.or(after);
          return page.limit(take);
        },
      }),
      (() => {
        let movesQuery = sb
          .from("stock_movements")
          .select("id,product_id,variant_id,delta,reason,created_at")
          .eq("workspace_id", ws);
        if (moveFilter) movesQuery = movesQuery.eq("product_id", moveFilter);
        return movesQuery.order("created_at", { ascending: false }).limit(moveLimit);
      })(),
    ]);
    const failed = p.error ?? v.error ?? m.error?.message;
    if (failed) {
      setError(humanError({ message: failed }));
      setState("error");
      return;
    }
    setProducts(p.rows);
    // الخيارات اتقرت بمفتاح الـ`id` (فريد)، فالترتيب اللي الشاشة كانت بتشوفه (`position`) بيتعمل هنا
    // — نفس الترتيب اللي كان بيجي من القاعدة، بس من غير ما الترقيم يعتمد على عمود مش فريد.
    const ordered = [...v.rows].sort((left, right) => {
      const byPosition = (left.position ?? Number.MAX_SAFE_INTEGER) - (right.position ?? Number.MAX_SAFE_INTEGER);
      return byPosition !== 0 ? byPosition : left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    });
    setVariants(ordered);
    setMoves((m.data ?? []) as MoveRow[]);
    setPartial(!p.complete || !v.complete);
    setState("ready");
  }, [moveFilter, moveLimit]);

  useEffect(() => {
    void load();
  }, [load]);

  // اسم المنتج والخيار على سطر الحركة: الحركة لوحدها رقم، والرقم من غير اسم مش تفسير.
  const productName = useMemo(() => new Map(products.map((product) => [product.id, product.name])), [products]);
  const variantLabel = useMemo(() => new Map(variants.map((variant) => [variant.id, variant.label])), [variants]);

  // One counter per product, and it is the one a sale moves: the options when there are options, the
  // product's own number otherwise. `stockLevels` is that rule, tested on its own.
  const rows = useMemo(() => {
    const byProduct = new Map<string, VariantRow[]>();
    for (const variant of variants) {
      const list = byProduct.get(variant.product_id) ?? [];
      list.push(variant);
      byProduct.set(variant.product_id, list);
    }
    return products.map((product) => {
      const options = byProduct.get(product.id) ?? [];
      const summary = stockLevels(product, options);
      const threshold = product.low_stock_at ?? 0;
      return {
        product,
        options,
        levels: summary.levels,
        movesFrom: summary.movesFrom,
        tracked: summary.tracked,
        total: summary.total,
        low: summary.tracked && summary.total !== null && threshold > 0 && summary.total <= threshold,
      };
    });
  }, [products, variants]);

  const shown = onlyLow ? rows.filter((row) => row.low) : rows;
  const trackedCount = rows.filter((row) => row.tracked).length;
  const untrackedCount = rows.length - trackedCount;
  const lowCount = rows.filter((row) => row.low).length;
  // Pieces on the shelf across every counted level — the number the header was missing while it said
  // «0 منتج متتبَّع» on a shop with four pieces in one option.
  // مجموع القطع اللي رقمها معروف. منتج متتبَّع ومجموعه مش مسجّل مش «0 قطعة»: بيتعد لوحده، والهيدر بيقول
  // كام منتج الرقم مش مغطيهم بدل ما ينسب لهم صفرًا.
  const pieces = rows.reduce((sum, row) => (row.total === null ? sum : sum + row.total), 0);
  const piecesUnknown = rows.filter((row) => row.tracked && row.total === null).length;
  const countedLevels = rows.reduce((sum, row) => sum + row.levels.filter((level) => level.stock !== null).length, 0);

  const adjust = async (productId: string, variantId: string | null, levelLabel: string) => {
    // ضغطة واحدة = نداء واحد. لو في طلب شغّال، الضغطة التانية بتتسقط بدل ما تعمل حركة مخزون تانية.
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      await adjustInner(productId, variantId, levelLabel);
    } catch (caught) {
      setNote({ tone: "error", text: humanError(caught, "التعديل مامشيش — جرّب تاني.") });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const adjustInner = async (productId: string, variantId: string | null, levelLabel: string) => {
    if (partial) {
      setNote({ tone: "error", text: "القايمة اللي على الشاشة ناقصة — مش هعدّل على رقم مش متأكد إنه هو اللي بيتباع. حدّثي الصفحة وجرّبي تاني." });
      return;
    }
    const value = Math.round(Number(delta));
    if (!delta.trim() || !Number.isFinite(value) || value === 0) {
      // الرسالة جانب الحقل + تعليمه + الفوكس عليه. قبل كده كانت بتتحط في بانر فوق الصفحة، والضغطة
      // كانت بتبان كأنها ماعملتش حاجة.
      setDeltaError(delta.trim() ? "اكتب رقم مش صفر (مثال: ‎+5 أو ‎-3)." : "اكتب الفرق الأول — رقم موجب للتوريد أو سالب للخصم.");
      requestAnimationFrame(() => {
        document.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
      });
      return;
    }
    setDeltaError(null);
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
          ? `${levelLabel}: الستوك بقى ${data.newStock} بدل ${data.oldStock ?? "—"}، والحركة اتسجلت في الدفتر.`
          : `${levelLabel}: الكمية اتعدلت والحركة اتسجلت.`,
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
            {partial ? (
              <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--danger-text, #b42318)" }}>
                القايمة ماجاتش كاملة — ممكن يكون فيه خيارات مش ظاهرة، والمنتج اللي ليه خيارات مش بيتعدّل من رقمه. حدّثي الصفحة، ولو فضلت ناقصة قوليلنا.
              </p>
            ) : null}
            {note ? (
              // A red 13px line at the top of the page is not a message: no background, no frame, nothing a
              // screen reader announces, and a screen away from the button that caused it.
              <Banner tone={note.tone === "error" ? "error" : "success"} onClose={() => setNote(null)}>{note.text}</Banner>
            ) : null}
            <Card
              title={`${trackedCount} منتج متتبَّع · ${pieces.toLocaleString("en-US")} قطعة${piecesUnknown ? ` + ${piecesUnknown} منتج مجموعهم مش مسجّل` : ""} · ${lowCount} تحت الحد`}
              description={`${countedLevels.toLocaleString("en-US")} مستوى مخزون بيتعدّ (منتج أو خيار)${untrackedCount ? ` · ${untrackedCount} منتج من غير عدّ` : ""}. اللي بيتحرك مع البيع هو الخيار لما المنتج له خيارات، ورقم المنتج ساعتها مجموع للعرض بس.`}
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
                {shown.map(({ product, levels, movesFrom, tracked, total, low }) => (
                  <div key={product.id} style={{ display: "grid", gap: 6, padding: "10px 0", borderTop: "1px solid var(--border-hair)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{product.name}</strong>
                      {!product.active ? <Badge tone="neutral">موقوف</Badge> : null}
                      {low ? <Badge tone="warning">تحت الحد</Badge> : null}
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                        {!tracked
                          ? "غير متتبَّع"
                          : movesFrom === "variants"
                            ? `${total === null ? "المخزون مش مسجّل" : `${total.toLocaleString("en-US")} في المخزن`} (مجموع الخيارات)`
                            : `${total === null ? "المخزون مش مسجّل" : `${total.toLocaleString("en-US")} في المخزن`}`}
                      </span>
                      <Link href={`/products/${product.id}`} prefetch={false} style={{ marginInlineStart: "auto", fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                        صفحة المنتج
                      </Link>
                    </div>
                    {/* The level that moves, with its own number and its own button. A product with options
                        has no product-level box at all: typing there is what sold stock that did not exist. */}
                    <div style={{ display: "grid", gap: 4, paddingInlineStart: movesFrom === "variants" ? 12 : 0 }}>
                      {levels.map((level) => {
                        const key = level.id ?? `${product.id}-product`;
                        const open = editing === key;
                        return (
                          <div key={key} style={{ display: "grid", gap: 6 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)", minWidth: movesFrom === "variants" ? 120 : "auto" }}>
                                {movesFrom === "variants" ? level.label : "المنتج نفسه"}
                              </span>
                              <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                                {level.stock === null ? "غير متتبَّع" : `${level.stock.toLocaleString("en-US")} في المخزن`}
                              </span>
                              {/* A viewer keeps the button and the sentence, not a press that comes back 403:
                                  the role has to load before the button opens, and «لسه بيتحمّل» is not a no. */}
                              <button
                                type="button"
                                disabled={roleLoading || !canEdit}
                                title={roleLoading ? "بنتأكد من صلاحيتك…" : canEdit ? undefined : "دورك «مشاهد» — بيقرا المخزون ومابيعدّلش فيه. التعديل للمالك والمحرر."}
                                onClick={() => {
                                  if (!canEdit) {
                                    setNote({ tone: "error", text: "دورك «مشاهد» — بتقرا المخزون بس. عدّلي الكمية محتاجة دور مالك أو محرر." });
                                    return;
                                  }
                                  setEditing(open ? null : key);
                                  setDelta("");
                                  setDeltaError(null);
                                }}
                                style={{ marginInlineStart: "auto", minHeight: 30, padding: "0 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: canEdit ? "var(--text-secondary)" : "var(--text-muted)", fontSize: 12, fontWeight: 600, cursor: canEdit ? "pointer" : "not-allowed" }}
                              >
                                {open ? "إلغاء" : "عدّلي"}
                              </button>
                            </div>
                            {open ? (
                              <div style={{ display: "grid", gap: 8, gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) auto", alignItems: "end", paddingTop: 4 }}>
                                <div style={{ display: "grid", gap: 4 }}>
                                  <Input
                                    label="الفرق"
                                    value={delta}
                                    onChange={(next) => {
                                      setDelta(next);
                                      setDeltaError(null);
                                    }}
                                    placeholder="+5 أو -3"
                                    help="بالسالب للخصم، بالموجب للتوريد."
                                    invalid={Boolean(deltaError)}
                                  />
                                  {deltaError ? <ErrorLine>{deltaError}</ErrorLine> : null}
                                </div>
                                <label style={{ display: "grid", gap: 4 }}>
                                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>السبب</span>
                                  <select value={reason} onChange={(event) => setReason(event.target.value)} style={{ minHeight: 38, borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", padding: "0 10px", fontSize: 13 }}>
                                    <option value="adjust">جرد/تعديل</option>
                                    <option value="restock">توريد</option>
                                    <option value="return">مرتجع</option>
                                  </select>
                                </label>
                                <Button onClick={() => void adjust(product.id, level.id, movesFrom === "variants" ? level.label : "المنتج")} disabled={busy}>سجّلي</Button>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card
              title="آخر الحركات"
              description="آخر 60 حركة على المخزون: كل واحدة بسببها. أوردرات صفحة اللاندنج مش بتخصم من مخزون المتجر — الصفحة مش مربوطة بمنتج في الكتالوج، فالبيع اللي جاي منها مش بيظهر هنا."
            >
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end", marginBottom: 10 }}>
                <Select
                  label="المنتج"
                  value={moveFilter}
                  onChange={(next) => setMoveFilter(next)}
                  options={[{ value: "", label: "كل المنتجات" }, ...products.map((product) => ({ value: product.id, label: product.name }))]}
                />
                {moves.length >= moveLimit ? (
                  <Button kind="secondary" size="sm" onClick={() => setMoveLimit((current) => Math.min(current * 2, 600))}>
                    شوفي حركات أكتر
                  </Button>
                ) : null}
              </div>
              {moves.length === 0 ? (
                <EmptyState art="generic" title="مفيش حركات لسه" description="أول بيع أو تعديل هيسجّل حركة هنا." />
              ) : (
                <div style={{ display: "grid", gap: 4 }}>
                  {moves.map((move) => (
                    <div key={move.id} style={{ display: "flex", gap: 10, fontSize: "var(--text-xs)", color: "var(--text-secondary)", padding: "6px 0", borderTop: "1px solid var(--border-hair)" }}>
                      <span style={{ fontVariantNumeric: "tabular-nums", minWidth: 48, color: move.delta < 0 ? "var(--danger-text, #b42318)" : "var(--text-primary)", fontWeight: 700 }}>
                        {move.delta > 0 ? `+${move.delta}` : move.delta}
                      </span>
                      <span>
                        {move.product_id ? productName.get(move.product_id) ?? "منتج" : "منتج"}
                        {move.variant_id ? ` · ${variantLabel.get(move.variant_id) ?? ""}` : ""}
                      </span>
                      <span>{movementReason(move.reason)}</span>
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
