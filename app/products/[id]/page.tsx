"use client";
// صفحة المنتج — عنوان للمنتج الواحد.
//
// كل تعديل المنتج كان بيعيش في drawer جوه `/products`، فمنتج مالوش لينك: التاجر ميقدرش يبعته لحد،
// وميقدرش يرجع له بعد ما يقفل الشاشة. الصفحة دي بتفتح على `/products/<id>` وبتقرا الصف من نفس المكان،
// والتعديل بيفتح نفس الفورم اللي في القايمة — مش نسخة تانية منه.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, PageHeader, Skeleton, Toast } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { normalizeImages } from "@/lib/products/images";
import { egp } from "@/lib/store/money";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { readProductRow } from "@/lib/products/read-a-product";
import { stockLevels } from "@/lib/inventory/levels";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { Confirm } from "@/components/ui/confirm";
import ProductForm, { type FormProduct, type SavedProduct } from "../product-form";
import ProductPriceHistory from "@/components/product-price-history";

type Row = {
  id: string;
  name: string;
  price: number | null;
  sale_price: number | null;
  displayed_price: number | null;
  currency: string | null;
  image_url: string | null;
  /** نسخة ٨٠٠px (ميجريشن `0356`) — العمود ممكن يكون لسه مش متطبق، فبيتقرا في قراية واسعة بس. */
  image_800_url?: string | null;
  image_390_url?: string | null;
  collection: string | null;
  description: string | null;
  images: unknown;
  active: boolean;
  low_stock_at: number | null;
  image_alt: string | null;
  stock: number | null;
  product_url: string | null;
  tags: string[] | null;
  sku?: string | null;
};

const FIELDS = "id,name,price,sale_price,displayed_price,currency,image_url,image_alt,collection,description,images,active,low_stock_at,stock,product_url,tags,sku";
// نفس الأعمدة + نسخة ٨٠٠px. القراية الواسعة الأول؛ لو العمود لسه مش متطبق بترجع للضيقة.
const WIDE_FIELDS = `${FIELDS},image_800_url,image_390_url`;

const asForm = (row: Row): FormProduct => ({
  id: row.id,
  name: row.name,
  price: row.price,
  salePrice: row.sale_price,
  currency: row.currency,
  imageUrl: row.image_url,
  image800Url: row.image_800_url ?? null,
  image390Url: row.image_390_url ?? null,
  sku: row.sku ?? null,
  active: row.active,
  collection: row.collection,
  description: row.description,
  // الشكل الجديد `{url, alt, decorative}` والقديم نص — القارئ بيوحّدهم قبل ما الفورم يشوفهم.
  images: normalizeImages(row.images),
  imageAlt: row.image_alt ?? null,
  lowStockAt: row.low_stock_at,
  stock: row.stock ?? null,
  tags: Array.isArray(row.tags) ? row.tags : [],
});

function ProductPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const [row, setRow] = useState<Row | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  // المتجر اللي الشاشة مفتوحة عليه، بنفس طريقة شاشة المنتجات: من العضويات، مش من الصف.
  // الفورم بيقرا الدور من المتجر ده، ولما مكنش بيوصله كان `canEdit` بيبقى false وحقل الوسوم
  // بيظهر للتاجر قراية بس.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  // Whether the product has options: its count then lives on them, and the form must not offer a
  // second one. Read here because the form is opened from this page.
  const [hasOptions, setHasOptions] = useState(false);
  // الخيارات بكمياتها: الرقم اللي التاجر لازم يشوفه هو اللي بيبيع منه، مش رقم المنتج اللي بيقول «غير متتبَّع».
  const [optionLevels, setOptionLevels] = useState<Array<{ id: string; label: string; stock: number | null }>>([]);
  // What a save had to say that is not an error: a count the route dropped because the options own it.
  const [note, setNote] = useState<string | null>(null);
  // تأكيد الحفظ. صفحة المنتج دي هي مسار التعديل اللي التاجر بيستخدمه، وكانت بتقفل الفورم وتعدّل الصف
  // وتسكت — فالتاجر مش عارف إذا الحفظ نجح. الصفحة التانية (القايمة) بقت بتطلع توست، ودي لأ.
  const [toast, setToast] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removeNote, setRemoveNote] = useState<string | null>(null);
  // تكلفة المنتج نفسه. مكانها `product_costs` بمفتاح المنتج وبس — مش عمود على الصف.
  const [cost, setCost] = useState<number | null>(null);
  // نفس دالة شاشة المخزون، مش حساب تاني جنبها.
  const levels = useMemo(() => stockLevels({ id: row?.id ?? "", stock: row?.stock ?? null }, optionLevels), [row?.id, row?.stock, optionLevels]);
  const [costDraft, setCostDraft] = useState<string | null>(null);
  const [savingCost, setSavingCost] = useState(false);
  const [costError, setCostError] = useState<string | null>(null);
  const [costSaved, setCostSaved] = useState<string | null>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    // لينك من غير رقم منتج كان بيسيب الشاشة على الهياكل للأبد: `return` من غير حالة.
    if (!id) {
      setError("اللينك ناقص رقم المنتج — افتح المنتج من قايمة «المنتجات».");
      setState("error");
      return;
    }
    // «/products/new» مش معرّف غلط: ده الطريق اللي بيطلب منتج جديد، والفورم بيفتح فاضي.
    if (id === "new") {
      setRow(null);
      setState("ready");
      setFormOpen(true);
      return;
    }
    // القراية مابترميش: أي استثناء بقى جملة على الشاشة، مش هياكل فاضية للأبد.
    const read = await readProductRow(
      () => supabase().from("store_products").select(WIDE_FIELDS).eq("id", id).maybeSingle(),
      (failure) => humanError(failure, "مقدرناش نقرا المنتج — جرّب تاني."),
      () => supabase().from("store_products").select(FIELDS).eq("id", id).maybeSingle(),
    );
    if (read.state === "error") {
      setError(read.message);
      setState("error");
      return;
    }
    setRow(read.row as Row | null);
    const options = await supabase().from("store_variants").select("id,label,stock").eq("product_id", id);
    const optionRows = ((options.data ?? []) as Array<{ id: string; label: string; stock: number | null }>).filter(Boolean);
    setHasOptions(optionRows.length > 0);
    setOptionLevels(optionRows);
    // تكلفة المنتج: صف بمفتاح المنتج وبس. صف الخيار بيخص الخيار، ومش بيتقري هنا.
    const priced = await supabase().from("product_costs").select("cost").eq("product_id", id).is("variant_id", null).limit(1);
    const row2 = ((priced.data ?? [])[0] ?? null) as { cost?: unknown } | null;
    const value = row2 && row2.cost !== null && row2.cost !== undefined ? Number(row2.cost) : null;
    setCost(value !== null && Number.isFinite(value) ? value : null);
    setCostDraft(null);
    setState("ready");
  }, [id]);

  useEffect(() => {
    void (async () => {
      const { rows: workspaces } = await listWorkspaces(supabase() as unknown as Parameters<typeof listWorkspaces>[0]);
      setWorkspaceId(pickActive(workspaces, chosenWorkspace()));
    })();
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /**
   * Deleting a product a merchant created by mistake.
   *
   * A product is marked, never dropped: its options, the customer reviews and the purchase-order lines all
   * point at it with `on delete cascade`, so a row delete takes the shop's history with it. And a product
   * something already names — an order, a stock movement, a review, a supplier's order — is not deleted at
   * all: hiding it is the action that keeps the ledger honest, so the sentence offers that instead.
   */
  const remove = async () => {
    // الصف اللي مش متقرا مش سبب لسكوت: الزرار كان بيقفل المودال من غير ولا نداء، والتاجر يفهم إن
    // المسح «اشتغل». أي خروج من هنا بقى بيقول السبب.
    if (!row) {
      setError("المنتج ماتقراش لسه — حدّث الصفحة وجرّب تمسحه تاني.");
      return;
    }
    setRemoving(true);
    setError(null);
    setRemoveNote(null);
    try {
      const counts = await Promise.all([
        supabase().from("landing_order_items").select("id", { count: "exact", head: true }).eq("product_id", row.id),
        supabase().from("stock_movements").select("id", { count: "exact", head: true }).eq("product_id", row.id),
        supabase().from("store_reviews").select("id", { count: "exact", head: true }).eq("product_id", row.id),
        supabase().from("purchase_order_items").select("id", { count: "exact", head: true }).eq("product_id", row.id),
      ]);
      const used = counts.reduce((sum, answer) => sum + (answer.count ?? 0), 0);
      if (used > 0) {
        setRemoveNote(
          `المنتج ده مستخدم في ${used.toLocaleString("en-US")} سجل (أوردر أو حركة مخزون أو تقييم أو أمر شراء) — مينفعش يتمسح، لأن مسحه بيفصل السجل عن المتجر. عطّله بدل ما تمسحه: بيختفي من المتجر وسجله يفضل زي ما هو.`,
        );
        return;
      }
      // Read back, over a row that is still live: a refused write answers with no rows and no error, and
      // «اتمسح» over a product still on the shelf is the screen lying about the database.
      const write = await supabase()
        .from("store_products")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", row.id)
        .is("deleted_at", null)
        .select("id");
      // كل سبب بيرجع من هنا بيتقال جوه المودال، مش على الصفحة اللي وراه: المودال كان بيقفل، والسبب
      // بيتكتب وراه، فالتاجر يضغط «أيوه، امسح» ويشوف مفيش حاجة حصلت.
      if (write.error) {
        setRemoveNote(humanWriteError(write.error));
        return;
      }
      if (!((write.data ?? []) as unknown[]).length) {
        setRemoveNote("المنتج متمسحش — يا إما مش من حقك تمسحه، أو اتشال قبل كده. جرّب تاني.");
        return;
      }
      setConfirming(false);
      router.push("/products");
    } catch (caught) {
      setRemoveNote(humanError(caught));
    } finally {
      setRemoving(false);
    }
  };

  /**
   * حفظ تكلفة المنتج.
   *
   * الصف بيتكتب بمفتاح المنتج وبس، وفاضية = مش متتبَّعة (الصف بيتشال). والرد لازم يقول الرقم اللي اتكتب
   * فعلًا — «اتحفظ» فوق رقم قديم هو نفس الغلط اللي التقرير بيعمله.
   */
  const saveCost = async () => {
    if (!row || costDraft === null) return;
    setSavingCost(true);
    setCostError(null);
    setCostSaved(null);
    try {
      const session = await supabase().auth.getSession();
      const access = session.data.session?.access_token ?? "";
      const response = await fetch("/api/products/cost", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` },
        body: JSON.stringify({ productId: row.id, cost: costDraft.trim() === "" ? null : costDraft }),
      });
      const answer = (await response.json()) as { ok?: boolean; message?: string; cost?: number | null };
      if (!response.ok || answer.ok !== true) {
        setCostError(answer.message ?? "التكلفة ماتحفظتش — جرّب تاني.");
        return;
      }
      setCost(answer.cost ?? null);
      setCostDraft(null);
      setCostSaved(answer.cost === null || answer.cost === undefined ? "تكلفة المنتج بقت مش متتبَّعة." : `تكلفة المنتج بقت ${egp(answer.cost, row.currency ?? "EGP")}.`);
    } catch {
      setCostError("التكلفة ماتحفظتش — الشبكة قطعت. جرّب تاني.");
    } finally {
      setSavingCost(false);
    }
  };

  const saved = (next: SavedProduct) => {
    // The route answers with the row it wrote; the page shows that, not what the form hoped for.
    setRow((current) => (current ? { ...current, ...{ name: next.name, price: next.price, sale_price: next.salePrice, displayed_price: next.displayedPrice, currency: next.currency, image_url: next.imageUrl, collection: next.collection, description: next.description, images: next.images, active: next.active, low_stock_at: next.lowStockAt, stock: next.stock, sku: next.sku ?? current.sku } } : current));
    setFormOpen(false);
    // كل مسار بيحفظ منتج بيقول إنه حفظ. نفس الجملة على الشاشة، والقايمة بتقراها من نفس المكان.
    setToast("المنتج اتعدّل.");
    // A count the route dropped because the options own it: said here, because a silent success over a
    // number that was never written is the whole defect this form exists to avoid.
    if (next.stockIgnored) setNote("الكمية اللي كتبتيها ماتحفظتش: المنتج ده بيتحرك من خياراته — عدّلي كل خيار من جدول الخيارات.");
  };

  return (
    <Shell title="المنتج">
      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <PageHeader
          eyebrow="المنتجات"
          title={row?.name ?? "المنتج"}
          description="كل حاجة عن المنتج في صفحة واحدة، ولها لينك ينفع يتبعت."
          actions={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button kind="secondary" size="sm" href="/products" prefetch={false}>كل المنتجات</Button>
              {row ? <Button size="sm" onClick={() => setFormOpen(true)}>تعديل المنتج</Button> : null}
            </div>
          }
        />

        {state === "error" ? <Banner tone="error" title="قراية المنتج فشلت">{error}</Banner> : null}
        {/* سجل السعر: سطر لكل تغيير حقيقي — التاريخ جزء من المنتج، مش معلومة في اللوج. */}
        {state === "ready" && row ? <ProductPriceHistory productId={row.id} /> : null}
        {note ? <Banner tone="warning" title="اتحفظ، بس">{note}</Banner> : null}
        {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
        {state === "loading" ? (
          <Card title="بنقرا">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={16} width="40%" />
              <Skeleton />
            </div>
          </Card>
        ) : null}
        {state === "ready" && !row && id === "new" ? (
          <Card title="منتج جديد">
            <div style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
              اكتب اسم المنتج وسعره، واحفظ — المنتج بيتضاف للكتالوج ويظهر في المتجر على طول.
            </div>
          </Card>
        ) : null}
        {state === "ready" && !row && id !== "new" ? (
          <Card title="المنتج مش موجود">
            <div style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
              المنتج ده مش في متجر من متاجرك — يمكن اتأرشف أو اللينك غلط.
            </div>
          </Card>
        ) : null}

        {row ? (
          <>
            <Card title="السعر والمخزون">
              <div style={{ display: "grid", gap: 10, fontSize: "var(--text-13)" }}>
                <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: "var(--text-xl)", fontVariantNumeric: "tabular-nums" }}>{row.displayed_price === null ? "بلا سعر" : egp(row.displayed_price, row.currency ?? "EGP")}</strong>
                  {row.sale_price !== null && row.price !== null && row.sale_price < row.price ? (
                    <span style={{ color: "var(--text-muted)", textDecoration: "line-through" }}>{egp(row.price, row.currency ?? "EGP")}</span>
                  ) : null}
                  <Badge tone={row.active ? "success" : "neutral"}>{row.active ? "ظاهر في المتجر" : "موقوف"}</Badge>
                </div>
                {/* الرقم اللي بيتحرك. منتج ليه خيارات رقمه هو مجموع خياراته — و«غير متتبَّع» هنا كانت
                    بتقول للتاجر إن حاجة مش متتبَّعة وهو بيبيع منها كل يوم. */}
                <div>الكمية: {levels.movesFrom === "variants" ? (levels.total === null ? `${levels.counted ?? 0} من الخيارات (فيه ${levels.uncounted} خيار من غير عدّ)` : `${levels.total.toLocaleString("en-US")} — مجموع ${levels.levels.length} خيارات`) : row.stock === null ? "غير متتبَّع" : row.stock.toLocaleString("en-US")}</div>
                <div>حد التنبيه: {row.low_stock_at === null ? "مفيش" : row.low_stock_at.toLocaleString("en-US")}</div>
                <div style={{ display: "grid", gap: 6 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span>التكلفة:</span>
                    <input
                      className="field-input"
                      style={{ width: 120, textAlign: "end", fontVariantNumeric: "tabular-nums" }}
                      inputMode="decimal"
                      aria-label="تكلفة المنتج"
                      placeholder="مش متتبَّعة"
                      value={costDraft ?? (cost === null ? "" : String(cost))}
                      onChange={(event) => setCostDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") void saveCost();
                      }}
                    />
                    {costDraft !== null ? (
                      <Button size="sm" kind="secondary" onClick={() => void saveCost()} disabled={savingCost}>
                        {savingCost ? "بنحفظ…" : "احفظ التكلفة"}
                      </Button>
                    ) : null}
                  </div>
                  {costError ? (
                    <div role="alert" style={{ color: "var(--danger-text, #b42318)", fontSize: "var(--text-xs)" }}>{costError}</div>
                  ) : null}
                  {costSaved ? <div style={{ color: "var(--text-muted)", fontSize: "var(--text-xs)" }}>{costSaved}</div> : null}
                  {hasOptions ? (
                    <div style={{ color: "var(--text-muted)", fontSize: "var(--text-xs)" }}>
                      المنتج ده بيتسعّر من خياراته — تكلفة كل خيار بتتكتب في «كل الخيارات». الرقم ده للمنتج نفسه.
                    </div>
                  ) : null}
                </div>
                <div>المجموعة: {row.collection || "مفيش"}</div>
              </div>
            </Card>

            <Card title="الوصف والصورة">
              <div style={{ display: "grid", gap: 10, fontSize: "var(--text-13)" }}>
                <div style={{ whiteSpace: "pre-wrap", color: row.description ? "var(--text-primary)" : "var(--text-muted)" }}>
                  {row.description || "مفيش وصف مكتوب."}
                </div>
                {Array.isArray(row.images) && (row.images as string[]).length ? (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {(row.images as string[]).map((url) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={url} src={url} alt="" style={{ width: 88, height: 88, objectFit: "cover", borderRadius: 10, border: "1px solid var(--border-hair)" }} />
                    ))}
                  </div>
                ) : row.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={row.image_url} alt="" style={{ width: 132, height: 132, objectFit: "cover", borderRadius: 10, border: "1px solid var(--border-hair)" }} />
                ) : (
                  <div style={{ color: "var(--text-muted)" }}>مفيش صور.</div>
                )}
              </div>
            </Card>

            <Card title="اللينك">
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                {row.product_url ? (
                  <a href={row.product_url} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
                    <Button size="sm" kind="secondary">افتحي صفحة المنتج في المتجر ↗</Button>
                  </a>
                ) : (
                  <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش لينك للمنتج — بيتعمل لما المتجر يكون له رابط.</span>
                )}
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>لينك الصفحة دي: /products/{row.id.slice(0, 8)}…</span>
              </div>
            </Card>

            {/* Deleting is not a quick action beside the card in the list: it lives here, on the product's
                own page, with a sentence that says what stays behind. */}
            <Card title="مسح المنتج">
              <div style={{ display: "grid", gap: 10, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
                <span>
                  المسح بيشيل المنتج من المتجر ومن الكتالوج، وسجله (الأوردرات والحركات والتقييمات) بيفضل محفوظ. لو محتاج توقفه
                  بس، استعمل «موقوف» من التعديل.
                </span>
                {removeNote ? <Banner tone="warning" title="مش هينفع يتمسح">{removeNote}</Banner> : null}
                <div>
                  <Button
                    kind="tertiary"
                    size="sm"
                    loading={removing}
                    onClick={() => setConfirming(true)}
                  >
                    امسح المنتج
                  </Button>
                </div>
              </div>
            </Card>

            <Confirm
              open={confirming}
              title="مسح المنتج"
              body={removeNote ?? `«${row.name}» هيختفي من المتجر، وسجله وأوردراته هتفضل محفوظة.`}
              confirmLabel={removeNote ? "تمام" : "أيوه، امسح"}
              busy={removing}
              onCancel={() => setConfirming(false)}
              onConfirm={() => {
                if (removeNote) {
                  setConfirming(false);
                  return;
                }
                void remove();
              }}
            />

          </>
        ) : null}

        {/* **الفورم بره شرط الصف.** كان جوّه `row ? (…) : null`، فـ`/products/new` — اللي هو الطريق
            لطلب منتج جديد — كان بيرسم عنوان «منتج جديد» ونص «اكتب الاسم والسعر واحفظ»، والفورم نفسه
            مش موجود: صفر حقل وصفر زرار حفظ. شاشة بتوعد بعمل ومابتدّيش فيه. */}
        <ProductForm
          open={formOpen}
          product={row ? asForm(row) : null}
          collections={row?.collection ? [row.collection] : []}
          hasOptions={hasOptions}
          workspaceId={workspaceId}
          onClose={() => setFormOpen(false)}
          onSaved={saved}
        />
      </div>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <ProductPage />
    </AuthGuard>
  );
}
