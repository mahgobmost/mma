"use client";
// «كل الخيارات» — كل اختيارات المنتجات في مكان واحد، مجمّعة تحت منتجها.
//
// الاختيارات كانت مبعوترة: كل واحد جوه صفحة منتجه، فالسؤال «عندي كام اختيار؟ وأنهي واحد بلا سعر؟» مكنش
// ليه إجابة إلا بالتنقل. هنا كل اختيارات الكتالوج في جدول واحد تحت اسم المنتج، وكل صف هو صف حقيقي من
// `store_variants` — مفيش صف بيتولّد لوحده.
//
// المنتج اللي مالوش اختيارات بيظهر برضه، ومكتوب عليه «من غير اختيارات»: إخفاؤه كان هيخلّي الشاشة تقول
// «كل المنتجات ليها اختيارات» وهي مش كده.
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { money } from "@/lib/orders/status";
import { humanError } from "@/lib/ui/error-text";
import { readAllCursorRows } from "@/lib/db/cursor";

type Product = { id: string; name: string; active: boolean | null; price: number | null; stock: number | null };
import { costMap, costOf } from "@/lib/products/cost";
import { activeWorkspaceId } from "@/lib/workspaces/active";

type Variant = { id: string; product_id: string; label: string; price: number | null; stock: number | null; cost: number | null };
/** الخيار زي ما هو في القاعدة — التكلفة بتتحسب بعد القراية من `product_costs`. */
type RawVariant = { id: string; product_id: string; label: string; price: number | null; stock: number | null; position?: number | null };

const PRODUCT_PAGE = 1000;
const VARIANT_PAGE = 1000;
// سقف الحماية: ١٠٠ صفحة × ١٠٠٠ صف. اللي بيوقفه بيقول إنه وقف — مش بيقص بصمت.
const MAX_PAGES = 100;

function OptionsView() {
  const router = useRouter();
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const only = params.get("only") ?? "";

  const [products, setProducts] = useState<Product[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [capped, setCapped] = useState(false);
  // التكلفة اللي التاجر بيكتبها دلوقتي، لكل خيار على حدة. مفتاحها id الخيار.
  const [costDraft, setCostDraft] = useState<Record<string, string>>({});
  const [savingCost, setSavingCost] = useState<string | null>(null);
  const [costError, setCostError] = useState<{ id: string; message: string } | null>(null);
  const [costSaved, setCostSaved] = useState<string | null>(null);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value.trim()) next.set(key, value.trim());
    else next.delete(key);
    const search = next.toString();
    router.replace(search ? `/products/options/?${search}` : "/products/options/", { scroll: false });
  };

  const load = useCallback(async () => {
    const sb = supabase();
    // قراية كاملة بمفتاح، مش بمشي `range(page * 1000)`: المفتاح بيبدأ من آخر صف اتقرا، فمنتج بيتزوّد
    // وسط القراية مايزحّش الصفحات — والكتالوج ده هو اللي بيتحسب عليه الخيارات والتكلفة.
    const productRead = await readAllCursorRows<Product>({
      column: "name",
      direction: "asc",
      pageSize: PRODUCT_PAGE,
      maxPages: MAX_PAGES,
      fetch: (after, take) => {
        let query = sb.from("store_products").select("id,name,active,price,stock").is("deleted_at", null).order("name").order("id");
        if (after) query = query.or(after);
        return query.limit(take);
      },
    });
    if (productRead.error) {
      setError(humanError({ message: productRead.error }));
      setState("error");
      return;
    }
    const variantRead = await readAllCursorRows<RawVariant>({
      // `position` مش فريد وبيقبل الفراغ؛ المفتاح على الـ`id`، والترتيب اللي الشاشة عايزاه تحت.
      column: "id",
      direction: "asc",
      pageSize: VARIANT_PAGE,
      maxPages: MAX_PAGES,
      fetch: (after, take) => {
        let query = sb.from("store_variants").select("id,product_id,label,price,stock,position").order("id");
        if (after) query = query.or(after);
        return query.limit(take);
      },
    });
    if (variantRead.error) {
      setError(humanError({ message: variantRead.error }));
      setState("error");
      return;
    }
    const readProducts: Product[] = productRead.rows;
    const readVariants: Variant[] = [...variantRead.rows]
      .sort((left, right) => {
        const byPosition = (left.position ?? Number.MAX_SAFE_INTEGER) - (right.position ?? Number.MAX_SAFE_INTEGER);
        return byPosition !== 0 ? byPosition : left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
      })
      .map((row) => ({ ...row, cost: null as number | null }));
    // السقف لسه موجود كحماية من حلقة مالهاش آخر، بس بقى ١٠٠ ألف صف — واللي بيوقفه بيقول إنه وقف.
    const hitCap = !productRead.complete || !variantRead.complete;
    // التكلفة بقت في `product_costs`، والعمود القديم هو الاحتياطي. الشاشة كانت بتقرا العمود بس، فأول
    // ما يتوقف عن التحديث كل خيار هيقول «مفيش» — على شاشة فلوس.
    // المساحة من نفس دالة الشاشات — مش من صف منتج (الصف هنا مالوش `workspace_id` في القايمة).
    const { id: workspaceId } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    const costs = await costMap(sb as never, workspaceId ?? "");
    const merged = readVariants.map((option) => {
      const product = readProducts.find((row) => row.id === option.product_id);
      if (!product) return option;
      const cost = costOf(costs, { id: product.id, cost: null }, { id: option.id, cost: null });
      return { ...option, cost };
    });
    setProducts(readProducts);
    setVariants(merged);
    setCapped(hitCap);
    setState("ready");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // الحفظ بيروح لـ`/api/products/cost`، والصف بيتكتب بمفتاح الخيار وبس. فاضية = مش متتبَّعة، وبتتشال.
  const saveCost = async (productId: string, optionId: string, label: string) => {
    const draft = costDraft[optionId];
    if (draft === undefined) return;
    setSavingCost(optionId);
    setCostError(null);
    setCostSaved(null);
    try {
      const session = await supabase().auth.getSession();
      const access = session.data.session?.access_token ?? "";
      const response = await fetch("/api/products/cost", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` },
        body: JSON.stringify({ productId, variantId: optionId, cost: draft.trim() === "" ? null : draft }),
      });
      const answer = (await response.json()) as { ok?: boolean; message?: string; cost?: number | null };
      if (!response.ok || answer.ok !== true) {
        setCostError({ id: optionId, message: answer.message ?? "التكلفة ماتحفظتش — جرّب تاني." });
        return;
      }
      setVariants((current) => current.map((option) => (option.id === optionId ? { ...option, cost: answer.cost ?? null } : option)));
      setCostDraft((current) => {
        const next = { ...current };
        delete next[optionId];
        return next;
      });
      setCostSaved(answer.cost === null || answer.cost === undefined ? `تكلفة «${label}» بقت مش متتبَّعة.` : `تكلفة «${label}» بقت ${money(answer.cost)}.`);
    } catch {
      setCostError({ id: optionId, message: "التكلفة ماتحفظتش — الشبكة قطعت. جرّب تاني." });
    } finally {
      setSavingCost(null);
    }
  };

  const groups = useMemo(() => {
    const byProduct = new Map<string, Variant[]>();
    for (const variant of variants) {
      const list = byProduct.get(variant.product_id) ?? [];
      list.push(variant);
      byProduct.set(variant.product_id, list);
    }
    const needle = query.trim().toLowerCase();
    return products
      .map((product) => ({ product, options: byProduct.get(product.id) ?? [] }))
      .filter((group) => {
        if (only === "options" && group.options.length === 0) return false;
        if (only === "priced" && !group.options.some((option) => option.price === null)) return false;
        if (only === "empty" && !group.options.some((option) => option.stock === 0)) return false;
        if (!needle) return true;
        if (group.product.name.toLowerCase().includes(needle)) return true;
        return group.options.some((option) => option.label.toLowerCase().includes(needle));
      });
  }, [products, variants, query, only]);

  const optionCount = variants.length;
  const withoutPrice = variants.filter((option) => option.price === null).length;
  const withoutCost = variants.filter((option) => option.cost === null).length;
  const outOfStock = variants.filter((option) => option.stock === 0).length;

  return (
    <Shell title="كل الخيارات">
      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <PageHeader
          title="كل الخيارات"
          description="كل اختيارات المنتجات مجمّعة تحت منتجها: السعر والرصيد والتكلفة، وكل صف هو اختيار حقيقي في الكتالوج."
          actions={<Button kind="secondary" href="/products" prefetch={false}>المنتجات</Button>}
        />

        <Card title="الفلتر">
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))" }}>
            <Input label="دوّري" value={query} onChange={(next) => setParam("q", next)} placeholder="اسم منتج أو اختيار" />
            <Select
              label="اعرضي"
              value={only}
              onChange={(next) => setParam("only", next)}
              options={[
                { value: "", label: "الكل" },
                { value: "options", label: "اللي ليها اختيارات" },
                { value: "priced", label: "فيها اختيار من غير سعر" },
                { value: "empty", label: "فيها اختيار خلص" },
              ]}
            />
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            <Badge tone="neutral">{`${optionCount} اختيار`}</Badge>
            <Badge tone={withoutPrice ? "warning" : "neutral"}>{`${withoutPrice} من غير سعر`}</Badge>
            <Badge tone={withoutCost ? "warning" : "neutral"}>{`${withoutCost} من غير تكلفة`}</Badge>
            <Badge tone={outOfStock ? "warning" : "neutral"}>{`${outOfStock} خلص`}</Badge>
          </div>
        </Card>

        {state === "error" ? <Banner tone="error" title="قراية الاختيارات فشلت">{error}</Banner> : null}
        {costSaved ? <Banner tone="success" title="التكلفة اتحفظت" onClose={() => setCostSaved(null)}>{costSaved}</Banner> : null}
        {capped ? <Banner sticky tone="warning" title="الشاشة مش كاملة">الكتالوج أكبر من اللي الشاشة بتقراه في مرة واحدة — الفلتر بيشتغل على اللي اتقرا بس. ضيّق الفلتر عشان تشوف الباقي.</Banner> : null}

        {state === "loading" ? (
          <Card title="بنقرا">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={14} width="45%" />
              <Skeleton />
              <Skeleton width="75%" />
            </div>
          </Card>
        ) : null}

        {state === "ready" && !groups.length ? (
          <Card>
            <EmptyState
              art="orders"
              title={query || only ? "مفيش حاجة بالفلتر ده" : "مفيش منتجات"}
              description={query || only ? "مفيش منتج أو اختيار مطابق. امسحي الفلتر تشوفي الكل." : "الكتالوج فاضي — ضيفي منتج الأول."}
              action={<Button size="sm" kind="secondary" href="/products" prefetch={false}>المنتجات</Button>}
            />
          </Card>
        ) : null}

        {state === "ready"
          ? groups.map((group) => (
              <Card
                key={group.product.id}
                title={group.product.name}
                description={
                  group.options.length
                    ? `${group.options.length} اختيار · سعر المنتج ${group.product.price === null ? "مفيش" : money(group.product.price)}`
                    : "من غير اختيارات — بيتعرض بسعره الأساسي"
                }
              >
                {group.options.length ? (
                  <div style={{ overflowX: "auto" }}>
                    <table className="kit-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--text-13)" }}>
                      <thead>
                        <tr>
                          <th style={{ textAlign: "start", padding: "8px 10px" }}>الاختيار</th>
                          <th style={{ textAlign: "end", padding: "8px 10px" }}>السعر</th>
                          <th style={{ textAlign: "end", padding: "8px 10px" }}>الرصيد</th>
                          <th style={{ textAlign: "end", padding: "8px 10px" }}>التكلفة</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.options.map((option) => (
                          <tr key={option.id}>
                            <td style={{ padding: "8px 10px" }}>{option.label}</td>
                            <td style={{ padding: "8px 10px", textAlign: "end", fontVariantNumeric: "tabular-nums" }}>{option.price === null ? "مفيش" : money(option.price)}</td>
                            <td style={{ padding: "8px 10px", textAlign: "end", fontVariantNumeric: "tabular-nums" }}>
                              {option.stock === null ? "غير متتبَّع" : option.stock === 0 ? <Badge tone="warning">خلص</Badge> : option.stock.toLocaleString("en-US")}
                            </td>
                            <td style={{ padding: "8px 10px", textAlign: "end" }}>
                              <div style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "flex-end" }}>
                                <input
                                  className="field-input"
                                  style={{ width: 92, textAlign: "end", fontVariantNumeric: "tabular-nums" }}
                                  inputMode="decimal"
                                  aria-label={`تكلفة ${option.label}`}
                                  value={costDraft[option.id] ?? (option.cost === null ? "" : String(option.cost))}
                                  placeholder="مش متتبَّعة"
                                  onChange={(event) => setCostDraft((current) => ({ ...current, [option.id]: event.target.value }))}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") void saveCost(group.product.id, option.id, option.label);
                                  }}
                                />
                                {costDraft[option.id] !== undefined ? (
                                  <Button size="sm" kind="secondary" onClick={() => void saveCost(group.product.id, option.id, option.label)} disabled={savingCost === option.id}>
                                    {savingCost === option.id ? "بنحفظ…" : "احفظ"}
                                  </Button>
                                ) : null}
                              </div>
                              {costError && costError.id === option.id ? (
                                <div style={{ color: "var(--danger-text, #b42318)", fontSize: "var(--text-xs)", marginTop: 4 }} role="alert">
                                  {costError.message}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>منتج بيتعرض بسعره الأساسي، مالوش اختيارات.</div>
                )}
              </Card>
            ))
          : null}
      </div>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <Suspense fallback={<div style={{ height: 200 }} />}>
        <OptionsView />
      </Suspense>
    </AuthGuard>
  );
}
