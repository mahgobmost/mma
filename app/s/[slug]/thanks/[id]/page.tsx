// After an order: what was ordered, what it costs, and what happens next.
//
// The order is read by its own id, which is a UUID nobody can guess, and only when it belongs to the
// store in the link — a thank-you page that would show any order to anyone holding an id is a page
// that leaks names and phone numbers. A cancelled or unknown order says so plainly instead of
// congratulating the customer on an order that is not going to ship.
import { PurchaseOnce } from "../../../../../components/store/purchase-once";
import { egp } from "../../../../../lib/store/money";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../../lib/landing/public-reader";
import { displayFor, storePixels } from "../../../pixels";
import { StorePixels } from "../../../../../components/store/pixels";
import { collectionsFor } from "../../../collections";
import { storeMeta, withBrand } from "../../../metadata";
import { storePath } from "../../../../../lib/store/slice";
import { orderChatLink } from "../../../../../lib/store/whatsapp";
import { TEXT_PAGE_MAX } from "../../../../../lib/store/widths";
import { sectionPad, type StoreTheme } from "../../../../../lib/store/themes";
import { storePage } from "../../../../../lib/store/page";
import { StoreFrame } from "../../../../../components/store/frame";
import { StoreNotFound } from "../../../../../components/store/not-found";
import { TrustBadges } from "../../../../../components/store/shell";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; id: string }> }): Promise<Metadata> {
  const { slug, id } = await params;
  const meta = await storeMeta(slug);
  // The shop's own order number when the row has one, so the tab and the page say the same thing. A
  // title reading «أوردر #9133fbd5» above a page reading «أوردر 183» is the same order told twice.
  const read = await publicReader().from("landing_orders").select("order_no").eq("id", id).maybeSingle();
  const orderNo = (read.data as { order_no?: number | null } | null)?.order_no ?? null;
  const shown = orderNo === null ? id.slice(0, 8) : String(orderNo);
  // The order number, not the customer's name: a tab and a shared link must not carry a person's name.
  return { title: withBrand(`أوردر #${shown}`, meta.brand), description: `${meta.brand} — ${"تم تسجيل أوردرك، والدفع عند الاستلام."}` };
}

type Order = {
  id: string;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  total: number | null;
  product_id: string | null;
  order_no: number | null;
  quantity: number | null;
  status: string;
  created_at: string;
};

const CANCELLED = new Set(["cancelled", "canceled", "returned", "shipment_returned"]);

export default async function ThanksPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  // `?theme=` renders this page in another look without writing anything, the same as the home page.
  searchParams?: Promise<{ theme?: string }>;
}) {
  const { slug, id } = await params;
  const store = await storePage(slug, (await searchParams)?.theme ?? null);
  if (!store) return notFound();
  const { theme, brand } = store;

  const found = await publicReader()
    .from("landing_orders")
    .select("id,name,phone,governorate,address,bundle,total,status,created_at,product_id,quantity,order_no")
    .eq("id", id)
    .eq("workspace_id", store.workspace_id)
    .maybeSingle();
  const order = found.data as Order | null;
  // An order id that is not this store's is not a page: the shop's own 404 says so, and never shows a
  // stranger's name and phone number.
  if (!order) {
    return <StoreNotFound slug={slug} kind="order" theme={theme} brand={brand} hasContact={store.hasContact} />;
  }

  const cancelled = CANCELLED.has((order.status ?? "").toLowerCase());
  // القرايات المستقلة كلها مع بعض: البكسلات وعملة المنتج وعملة المتجر ومجموعات الترويسة. قبل كده
  // كانت واحدة ورا التانية، والعميل بيقف بعد ما الأوردر يتسجل **١.٥ ثانية** على شاشة فاضية قبل ما
  // صفحة الشكر تظهر — والانتظار ده على أهم لحظة في الرحلة.
  const [pixels, productCurrencyRow, pricing, menuCollections] = await Promise.all([
    // The pixel script and the events that use it come from the same answer: a shop with no pixel gets
    // no script and no event, instead of an event aimed at a function nobody loaded.
    storePixels(slug),
    // The currency the shop sells in, from the product the order names. A shop selling in dollars that
    // reports EGP to the ad platform misprices every sale it counts.
    order.product_id
      ? publicReader().from("store_products").select("currency").is("deleted_at", null).eq("id", order.product_id).maybeSingle()
      : Promise.resolve({ data: null }),
    // العملة اللي الصفحة بتعرض بيها + قايمة العملات. عملة المتجر الأساسية (اللي الفلوس بتتسجل بيها)
    // هي أول عنصر في القايمة — البيكسل بيبلّغ بيها، والأرقام المعروضة بتتحوّل في `egp()`.
    displayFor(store.body?.options),
    collectionsFor(store.workspace_id),
  ]);
  const hasPixel = Boolean(pixels.meta || pixels.tiktok);
  const productCurrency = (productCurrencyRow.data as { currency?: string | null } | null)?.currency ?? null;
  // عملة الفلوس اللي اتخصمت فعلاً: عملة المتجر الأساسية. الأوردر بيتسجل بالجنيه، والبيكسل بياخد الكود
  // ده — عرض الصفحة ممكن يكون بعملة تانية، والحدث لازم يوصف اللي اتدفع.
  const currency = (pricing.choices[0]?.code ?? productCurrency ?? "EGP").trim() || "EGP";
  // The shop's own order number when the row has one, and the first characters of the id only as the
  // fallback for an order written before the number existed. A customer reads this back on the phone.
  const number = order.order_no === null || order.order_no === undefined ? order.id.slice(0, 8) : String(order.order_no);
  // The shop's own number, in the order a customer would reach it: the one the merchant gave for
  // WhatsApp first, then the phone.
  const shopNumber = store.body.options?.contact?.whatsapp?.trim() || store.body.options?.contact?.phone?.trim() || "";
  const chatLink = orderChatLink(shopNumber, number);

  return (
    <StoreFrame menu={store.menu}
      slug={slug}
      brand={brand}
      theme={theme}
      hasContact={store.hasContact}
      collections={menuCollections}
      maxWidth={TEXT_PAGE_MAX}
    >
      <StorePixels pixels={pixels} />
      {/* The one event an ad platform is paid to see: it fires on the page a shopper lands on after
          ordering, and only for an order that is not cancelled. */}
      {/* A refresh is not a second sale: the order is counted once, keyed by its own id in this browser. */}
      {/* A shop with no pixel configured renders nothing here. Rendering the component anyway called a
          function the page never loaded: the live check found `fbq` undefined and no request to the
          provider, which reads as "this shop sells nothing" to the ad platform. */}
      {cancelled || !hasPixel ? null : (
        <PurchaseOnce
          orderId={order.id}
          total={order.total}
          currency={currency}
          contentIds={order.product_id ? [order.product_id] : []}
          numItems={order.quantity ?? 1}
        />
      )}
      <section style={{ padding: sectionPad(), display: "grid", gap: 14 }}>
        <span style={{ fontSize: theme.label.size, fontWeight: theme.label.weight, letterSpacing: theme.label.letter, color: theme.muted, textTransform: theme.label.transform }}>
          {cancelled ? "أوردر ملغي" : "تم تسجيل الأوردر"}
        </span>
        <h1 className="st-page-title" style={{ margin: 0, fontSize: `clamp(26px, 5vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter }}>
          {cancelled ? "الأوردر ده ملغي" : "وصلنا أوردرك"}
        </h1>
        <p style={{ margin: 0, fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 620 }}>
          {cancelled
            ? "الأوردر مسجّل عندنا كملغي، فمش هيتشحن ومش هيتحسب. لو ده مش مقصود كلّمنا على واتساب وهنراجعه."
            : `رقم الأوردر ${number}. هنكلمك على ${order.phone} قبل الشحن — الدفع عند الاستلام.`}
        </p>

        <div style={{ border: `1px solid ${theme.line}`, borderRadius: theme.radius, background: theme.card, padding: 16, display: "grid", gap: 10, marginTop: 6 }}>
          <Row theme={theme} label="الأوردر" value={`#${number}`} />
          <Row theme={theme} label="اللي طلبته" value={order.bundle ?? "—"} />
          <Row theme={theme} label="المحافظة" value={order.governorate} />
          <Row theme={theme} label="العنوان" value={order.address} />
          <Row theme={theme} label="الإجمالي" value={order.total === null ? "مش مسجّل" : egp(order.total, pricing.money)} strong />
          <Row theme={theme} label="الدفع" value={cancelled ? "—" : "عند الاستلام"} />
        </div>

        {!cancelled ? <TrustBadges theme={theme} returnsDays={store.body?.options?.returnsDays ?? null} /> : null}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
          <Link
            href={storePath(slug)}
            style={{ background: theme.accent, color: theme.accentInk, borderRadius: theme.button.radius, padding: "12px 20px", fontWeight: theme.button.weight, textDecoration: "none", fontSize: 15 }}
          >
            رجوعي للمتجر
          </Link>
          <Link
            href={storePath(slug, "track")}
            style={{ border: `1px solid ${theme.line}`, color: theme.ink, borderRadius: theme.button.radius, padding: "12px 20px", fontWeight: 700, textDecoration: "none", fontSize: 15 }}
          >
            تتبعي أوردرك
          </Link>
          {/* The WhatsApp button is the shop's number, not the customer's: a button that opens a chat
              with yourself is a dead end. No number on the store, no button. */}
          {chatLink ? (
            <a
              href={chatLink}
              target="_blank"
              rel="noreferrer"
              style={{ border: `1px solid ${theme.line}`, color: theme.ink, borderRadius: theme.button.radius, padding: "12px 20px", fontWeight: 700, textDecoration: "none", fontSize: 15 }}
            >
              كلّمي المتجر على واتساب
            </a>
          ) : null}
        </div>
      </section>
    </StoreFrame>
  );
}

function Row({ theme, label, value, strong = false }: { theme: StoreTheme; label: string; value: string; strong?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, borderBottom: `1px solid ${theme.line}`, paddingBottom: 8, fontSize: 14 }}>
      <span style={{ color: theme.muted }}>{label}</span>
      <span style={{ fontWeight: strong ? 800 : 700, textAlign: "left", color: theme.ink }}>{value}</span>
    </div>
  );
}
