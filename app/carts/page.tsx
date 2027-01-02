"use client";
// The carts that did not become orders.
//
// A cart row is written by the storefront while the shopper is still shopping, so this screen can say
// what she left and how long ago — and, once she typed her number at checkout, who to ask. A cart with
// no phone is still shown: it is a real cart, it just cannot be called back, and hiding it would make
// the shop look emptier than it is.
//
// The lines are ids and quantities, never prices. What the cart is worth is priced here from the
// product rows, so a number on this screen is the shop's price and not the browser's.
import { likeContains } from "@/lib/search/like";
import { roundMoney } from "@/lib/money/round";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { shownPrice } from "@/lib/store/money";
import { waNumber } from "@/lib/store/whatsapp";
import { humanError } from "@/lib/ui/error-text";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { money as moneyOf } from "@/lib/money/format";
import { abandonedAfterMinutes, cartStatus, cartStatusLabel, DEFAULT_ABANDONED_AFTER_MINUTES, readCartsSettings, type CartStatus } from "@/lib/store/cart-status";

type Line = { productId: string; variantId?: string | null; qty: number };
type Cart = {
  id: string;
  token: string;
  phone: string | null;
  lines: Line[];
  last_seen_at: string;
  recovered_order_id: string | null;
  /** أول لحظة وصلت فيها العميلة لخطوة البيانات. null = السلة لسه في التصفح. */
  checkout_started_at?: string | null;
  store_id?: string | null;
};

// Priced by what the line actually names: a cart line that picked «60 مل» costs what that option
// costs, and showing the base price would put a wrong number on the screen the merchant calls from.
const priceOf = new Map<string, { name: string; price: number | null }>();
const variantPrice = new Map<string, number | null>();

/** «قبل 3 ساعات» من وقت آخر زيارة. الأرقام لاتينية زي باقي الشاشات. */
function ago(iso: string): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "وقت مش معروف";
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 60) return `قبل ${minutes} دقيقة`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `قبل ${hours} ساعة`;
  const days = Math.round(hours / 24);
  return `قبل ${days} يوم`;
}

/**
 * The reminder the merchant sends from her own WhatsApp. It names what the customer left behind and, when
 * every line has a price, the total — facts off the cart, never a discount or a deadline nobody offered.
 */
function reminderMessage(lines: Line[], total: number | null): string {
  const parts = lines
    .map((line) => `${priceOf.get(line.productId)?.name ?? "منتج"} × ${line.qty}`)
    .join(" · ");
  const body = parts ? `وحشتينا! سلة حضرتك لسه محفوظة عندنا: ${parts}.` : "وحشتينا! سلة حضرتك لسه محفوظة عندنا.";
  // The goods, not «الإجمالي»: this number is the lines' prices with no delivery in it, and a message
  // that calls it the total promises the customer a price she will not be charged. What she pays is
  // decided by the governorate at checkout, and the sentence says so.
  const totalLine = total === null ? "" : ` البضاعة ${moneyOf(total)} والشحن بيتحسب حسب المحافظة.`;
  return `${body}${totalLine} تحبي نكمّل الأوردر؟`;
}

function CartsPage() {
  const router = useRouter();
  const params = useSearchParams();
  // The filter is in the URL, so «السلال اللي ليها رقم» is a link the merchant can keep or send.
  const query = params.get("q") ?? "";
  const only = params.get("only") ?? "";
  const days = params.get("days") ?? "";
  const filtered = Boolean(query || only || days);
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value.trim()) next.set(key, value.trim());
    else next.delete(key);
    const search = next.toString();
    router.replace(search ? `/carts/?${search}` : "/carts/", { scroll: false });
  };

  const [carts, setCarts] = useState<Cart[]>([]);
  /** عدد السلات في القاعدة (مش الصفوف اللي وصلت). `null` = مش معروف. */
  const [total, setTotal] = useState<number | null>(null);
  /**
   * مهلة «متروكة» لكل متجر، من إعداداته. الافتراضي ٣٠ دقيقة لما المتجر مش كاتب حاجة.
   *
   * المهلة لكل متجر مش للمساحة: متجرين في نفس الحساب ممكن يكون واحد شغال بعربية وواحد ببطاقة،
   * والمهلة اللي تناسب واحد مش بالضرورة تناسب التاني.
   */
  const [thresholds, setThresholds] = useState<Record<string, number>>({});
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    void (async () => {
      // السلال لكل متجر: القايمة كانت بتقرا `store_carts` بالـRLS بس، فالعضو في متجرين كان بيشوف أرقام
      // موبايلات عملاء وبنود سلال من متجر تاني — وزر الواتساب كان بيفتح محادثة مع عميلة مش بتاعته.
      const { id: workspaceId } = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (!workspaceId) {
        setError("مفيش متجر مفتوح — اختار متجر من الأعلى الأول.");
        setState("error");
        return;
      }
      // Filtered in the query, not on the page: a busy shop has more than the sixty carts that fit.
      // `count: "exact"` على نفس الفلاتر: القايمة بتعرض أول ٢٠٠ سلة، والعدّاد لازم يقول عدد القاعدة.
      let request = supabase().from("store_carts").select("id,token,phone,lines,last_seen_at,recovered_order_id,checkout_started_at,store_id", { count: "exact" }).eq("workspace_id", workspaceId);
      if (query.trim()) request = request.ilike("phone", likeContains(query));
      if (only === "reachable") request = request.not("phone", "is", null).is("recovered_order_id", null);
      if (only === "recovered") request = request.not("recovered_order_id", "is", null);
      if (only === "lost") request = request.is("phone", null);
      const since = Number(days);
      if (days.trim() && Number.isFinite(since) && since > 0) request = request.gte("last_seen_at", new Date(Date.now() - since * 86400000).toISOString());
      // العدّ الحقيقي مع القراية: القايمة بتعرض أول ٢٠٠ سلة، والعدّاد كان بيقول «٢٠٠ سلة» على متجر فيه آلاف.
      const read = await request.order("last_seen_at", { ascending: false }).limit(200);
      if (read.error) {
        setError(humanError(read.error));
        setState("error");
        return;
      }
      // A cart with no lines is not a cart: it is a row a browser left behind before it put anything in
      // it. Two of four rows in the list being empty is a list that cannot be worked from.
      const rows = ((read.data ?? []) as Cart[]).filter((cart) => (cart.lines ?? []).length > 0);
      setCarts(rows);
      setState("ready");

      // مهل «متروكة» من إعدادات المتاجر اللي ليها سلال في القايمة — قراية واحدة، ومن غيرها الافتراضي.
      const storeIds = [...new Set(rows.map((cart) => cart.store_id).filter((id): id is string => Boolean(id)))];
      if (storeIds.length) {
        const pages = await supabase().from("landing_pages").select("id,body").in("id", storeIds);
        const next: Record<string, number> = {};
        for (const page of (pages.data ?? []) as Array<{ id: string; body?: { options?: { carts?: { abandonedAfterMinutes?: unknown } } } }>) {
          next[page.id] = abandonedAfterMinutes(readCartsSettings(page.body?.options));
        }
        setThresholds(next);
      }

      // The products those carts point at, so the screen can say «سيرم فيتامين سي × 2» instead of an id.
      const ids = [...new Set(rows.flatMap((cart) => (cart.lines ?? []).map((line) => line.productId)).filter(Boolean))];
      if (!ids.length) return;
      const products = await supabase().from("store_products").select("id,name,price,displayed_price,sale_price").is("deleted_at", null).in("id", ids);
      for (const row of (products.data ?? []) as Array<{ id: string; name: string; price: number | null; displayed_price: number | null; sale_price: number | null }>) {
        // The price the shop actually charges, not the list price beside it: `shownPrice` is the one
        // rule the product page, the cart and the order use, so this screen cannot quote a number the
        // customer will not be asked for.
        const shown = shownPrice(row);
        priceOf.set(row.id, { name: row.name, price: shown === null ? null : Number(shown) });
      }
      // The options those lines chose, with their own prices.
      const variantIds = [...new Set(rows.flatMap((cart) => (cart.lines ?? []).map((line) => line.variantId)).filter((id): id is string => Boolean(id)))];
      if (variantIds.length) {
        const options = await supabase().from("store_variants").select("id,label,price").in("id", variantIds);
        for (const row of (options.data ?? []) as Array<{ id: string; label: string; price: number | null }>) {
          variantPrice.set(row.id, row.price === null ? null : Number(row.price));
        }
      }
      // One more render with the names in place.
      setCarts([...rows]);
    })();
  }, [query, only, days]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = carts;
  const nowMs = Date.now();
  // المهلة اللي المتجر كتبها، والافتراضي لما مش كاتب: «متروكة» بعد ٣٠ دقيقة من آخر زيارة.
  const thresholdOf = (cart: Cart) => (cart.store_id ? thresholds[cart.store_id] ?? DEFAULT_ABANDONED_AFTER_MINUTES : DEFAULT_ABANDONED_AFTER_MINUTES);
  const statusOf = (cart: Cart): CartStatus =>
    cartStatus({ lines: cart.lines, recoveredOrderId: cart.recovered_order_id, lastSeenAt: cart.last_seen_at }, nowMs, thresholdOf(cart));
  // القيمة من أسعار المنتجات نفسها، مش من المتصفح. سطر مالوش سعر بيخلي القيمة «مش مكتملة» — مش صفر.
  const valueOf = (cart: Cart): { total: number; unknown: boolean } => {
    const lines = cart.lines ?? [];
    const unitOf = (line: Line) => {
      const own = line.variantId ? variantPrice.get(line.variantId) : null;
      return own === undefined || own === null ? priceOf.get(line.productId)?.price ?? null : own;
    };
    return {
      total: lines.reduce((sum, line) => sum + (unitOf(line) ?? 0) * line.qty, 0),
      unknown: lines.some((line) => unitOf(line) === null),
    };
  };
  const reachable = carts.filter((cart) => cart.phone && !cart.recovered_order_id).length;
  const recovered = carts.filter((cart) => cart.recovered_order_id).length;
  // «متروكة» بتتحسب من الوقت، فمفيش عمود في القاعدة يتفلتر عليه — الفلتر بيتعمل على الصفوف اللي وصلت.
  const abandoned = carts.filter((cart) => statusOf(cart) === "abandoned");
  const abandonedValue = abandoned.reduce((sum, cart) => sum + valueOf(cart).total, 0);
  const abandonedUnknown = abandoned.some((cart) => valueOf(cart).unknown);
  const listed = only === "abandoned" ? abandoned : shown;

  return (
    <Shell title="السلال المتروكة">
      <PageHeader
        eyebrow="الطلبات"
        title="السلال المتروكة"
        description="السلال اللي اتفتحت واتقفلت من غير أوردر: إيه اللي كان فيها، وآخر مرة صاحبتها كانت بتتفرج."
        actions={
          <div className="w-full sm:w-auto">
            <Button kind={only === "reachable" ? "primary" : "secondary"} size="sm" full onClick={() => setParam("only", only === "reachable" ? "" : "reachable")}>
              {only === "reachable" ? "اعرضي كل السلال" : `اللي ليها رقم (${reachable})`}
            </Button>
          </div>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Badge tone={total !== null && total > carts.length ? "warning" : "neutral"}>
            {state === "loading" ? "بنقرا…" : total === null ? `${carts.length} سلة (العدد الكلي مش معروف)` : total > carts.length ? `معروض ${carts.length} من ${total.toLocaleString("en-US")} سلة` : `${total.toLocaleString("en-US")} سلة`}
          </Badge>
          {state === "ready" ? <Badge tone={abandoned.length ? "warning" : "neutral"}>{`${abandoned.length} متروكة`}</Badge> : null}
          {state === "ready" ? (
            <Badge tone="neutral">{abandonedUnknown ? "قيمة السلال المتروكة مش مكتملة — فيه منتج بلا سعر" : `قيمة السلال المتروكة ${moneyOf(abandonedValue)}`}</Badge>
          ) : null}
          {state === "ready" ? <Badge tone={reachable ? "info" : "neutral"}>{reachable} ليها رقم</Badge> : null}
          {state === "ready" && recovered ? <Badge tone="success">{recovered} رجعت أوردر</Badge> : null}
        </div>

        <Card title="فلتر" description="الفلتر محفوظ في اللينك — انسخي العنوان وابعته، أو ارجعي ليه بعد التحديث.">
          <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", alignItems: "end" }}>
            <Input label="رقم الموبايل" value={query} onChange={(next) => setParam("q", next)} placeholder="01…" inputMode="tel" />
            <Select
              label="نوع السلة"
              value={only}
              onChange={(next) => setParam("only", next)}
              options={[
                { value: "", label: "الكل" },
                { value: "abandoned", label: "متروكة" },
                { value: "reachable", label: "ليها رقم ولسه متروكة" },
                { value: "lost", label: "من غير رقم" },
                { value: "recovered", label: "رجعت أوردر" },
              ]}
            />
            <Select
              label="آخر زيارة"
              value={days}
              onChange={(next) => setParam("days", next)}
              options={[
                { value: "", label: "كل الوقت" },
                { value: "1", label: "آخر 24 ساعة" },
                { value: "7", label: "آخر 7 أيام" },
                { value: "30", label: "آخر 30 يوم" },
              ]}
            />
            <Button kind="secondary" onClick={() => router.replace("/carts/", { scroll: false })} disabled={!filtered}>امسحي الفلتر</Button>
          </div>
        </Card>

        {state === "error" ? <Banner tone="error" title="قراية السلال فشلت">{error}</Banner> : null}

        {state === "loading" ? (
          <Card title="بنقرا السلال">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={14} width="45%" />
              <Skeleton />
              <Skeleton width="75%" />
            </div>
          </Card>
        ) : null}

        {state === "ready" && !listed.length ? (
          <Card>
            <EmptyState
              art="orders"
              title={filtered ? "مفيش سلة بالفلتر ده" : "مفيش سلال متروكة"}
              description={
                filtered
                  ? "مفيش سلة مطابقة للفلتر. امسحي الفلتر تشوفي كل السلال."
                  : "السلة بتتسجل أول ما عميلة تضيف حاجة وتفتح السلة. لو لسه مفيش حاجة، يبقى محدش بدأ أوردر وسبه."
              }
              action={<Button size="sm" kind="secondary" href="/orders" prefetch={false}>افتحي الأوردرات</Button>}
            />
          </Card>
        ) : null}

        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-3)" }}>
          {listed.map((cart) => {
            const lines = cart.lines ?? [];
            const status = statusOf(cart);
            const { total, unknown: anyUnknown } = valueOf(cart);
            return (
              <li
                key={cart.id}
                className="kit-card"
                style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", boxShadow: "var(--shadow-card)", padding: "var(--space-4)" }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: "var(--text-base)", color: "var(--text-primary)" }}>
                    {cart.phone ? cart.phone : "من غير رقم"}
                  </span>
                  <Badge tone={status === "recovered" ? "success" : status === "abandoned" ? "warning" : "info"}>{cartStatusLabel(status)}</Badge>
                  {/* «بدأت الدفع» حقيقة تانية غير الحالة: سلة مفتوحة ممكن تكون وصلت لخطوة البيانات،
                      وسلة متروكة ممكن تكون قفلت من التصفح. الاتنين بيتقالوا. */}
                  {cart.checkout_started_at ? <Badge tone="neutral">بدأت الدفع</Badge> : null}
                  {cart.phone ? null : <Badge tone="neutral">مفيش رقم</Badge>}
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{ago(cart.last_seen_at)}</span>
                </div>

                <div style={{ marginTop: 8, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.9 }}>
                  {lines.length
                    ? lines.map((line) => `${priceOf.get(line.productId)?.name ?? "منتج مش موجود"} × ${line.qty}`).join(" · ")
                    : "السلة فاضية"}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
                  <span style={{ fontWeight: 700, fontSize: "var(--text-13)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                    {anyUnknown ? "قيمة البضاعة مش مكتملة — فيه منتج بلا سعر" : moneyOf(total)}
                  </span>
                  {cart.phone && waNumber(cart.phone) ? (
                    <a
                      href={`https://wa.me/${waNumber(cart.phone)}?text=${encodeURIComponent(reminderMessage(lines, anyUnknown ? null : roundMoney(total)))}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ textDecoration: "none" }}
                    >
                      <Button size="sm" kind="secondary">كلّميها على واتساب</Button>
                    </a>
                  ) : null}
                  {cart.phone ? (
                    <Button size="sm" kind="tertiary" href={`/orders/?q=${encodeURIComponent(cart.phone)}`} prefetch={false}>أوردرات الرقم ده</Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>

        <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", margin: 0 }}>
          السلة بتتسجل من المتجر نفسه، والأسعار هنا بتتحسب من أسعار المنتجات مش من المتصفح.
        </p>
      </div>
    </Shell>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div style={{ height: 200 }} />}>
      <CartsPage />
    </Suspense>
  );
}
