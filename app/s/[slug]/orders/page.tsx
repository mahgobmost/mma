// «طلباتي»: what this phone bought from this shop.
//
// A cash-on-delivery customer has no account, so her orders are found by the number she typed when
// she bought. The page asks for the phone, reads only that shop's orders, and shows the same facts
// the merchant sees — without the full address: a phone number is not a login, so the screen shows
// enough to recognise an order and not enough to read someone's home address out of it.
import { normalizePhone } from "../../../../lib/orders/phone";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../lib/landing/public-reader";
import { storeMeta, storeDescription, withBrand } from "../../metadata";
import { storePath } from "../../../../lib/store/slice";
import { sectionPad } from "../../../../lib/store/themes";
import { storePage } from "../../../../lib/store/page";
import { displayFor } from "../../pixels";
import { egp } from "../../../../lib/store/money";
import { STATUS_LABELS } from "../../../../lib/cod/lifecycle";
import { StoreFrame, StorePageTitle } from "../../../../components/store/frame";
import { storeDate } from "@/lib/store/dates";

export const dynamic = "force-dynamic";

type OrderRow = {
  id: string;
  order_no: number | null;
  status: string | null;
  total: number | null;
  bundle: string | null;
  created_at: string;
  governorate: string | null;
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = await storeMeta(slug);
  return { title: withBrand("طلباتي", meta.brand), description: storeDescription(meta, "طلباتك من المتجر") };
}

export default async function MyOrdersPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ phone?: string }> }) {
  const { slug } = await params;
  // عملة العرض اللي الزائر اختارها بسعر صرف التاجر — الإجمالي المعروض مش رقم مخزّن.
  const { phone: phoneRaw, asked: askedRaw } = await searchParams as { phone?: string; asked?: string };
  const phone = (phoneRaw ?? "").replace(/[\s-]/g, "");
  const valid = /^0?1[0-9]{9}$/.test(phone);
  // «اتسأل» مش زي «لسه ماسألش». الفورم GET بيرجع لنفس الصفحة بالرقم في العنوان: قبل كده فاضي = نفس
  // الصفحة بالحرف، فالزرار كان بيبان شغال ومابيعملش حاجة ومابيقولش ليه. `phone` موجود في العنوان يعني
  // الشخص دوس فعلًا، وساعتها الرقم الغلط بيتقال تحت الحقل.
  // حقل فاضي بيتشال من عنوان الـGET، فالصفحة كانت بترجع بنفس العنوان بالحرف ومش عارفة إن حد دوس.
  // `asked` حقل مخفي بيتبعت دايمًا، فالسؤال بيتعرف عليه من العنوان مش من وجود الرقم.
  const asked = askedRaw !== undefined || phoneRaw !== undefined;
  const refusal = !asked || valid ? "" : phone ? "الرقم مش مظبوط — اكتب 11 رقم يبدأوا بـ 01." : "اكتب رقم الموبايل اللي طلبت بيه.";
  const store = await storePage(slug);
  if (!store) return notFound();
  const money = (await displayFor(store.body?.options)).money;
  const { theme, brand } = store;

  // The same number written four ways is the same customer, so the four spellings are asked for as
  // four exact values. This used to be `ilike '%last nine%'`, which matched any number that merely
  // contained those nine digits: whoever knew a phone number could read that person's orders — the
  // order number, the status, the total and the date. A phone number is not a login, and a search that
  // answers «everyone with these digits» is worse than no search at all.
  const normal = valid ? normalizePhone(phone) : "";
  const spellings = normal
    ? [normal, `+20${normal.slice(1)}`, `20${normal.slice(1)}`, normal.slice(-9)]
    : [];
  const read = spellings.length
    ? await publicReader()
        .from("landing_orders")
        .select("id,order_no,status,total,bundle,created_at,governorate")
        .eq("workspace_id", store.workspace_id)
        .in("phone", spellings)
        .order("created_at", { ascending: false })
        .limit(20)
    : { data: [] as OrderRow[] };
  // فشل قراءة مش «مفيش طلبات»: عميل بيتابع أوردر حقيقي كان بيتبلّغ إنه ماعندوش أوردر، فيتصل بخدمة
  // العملاء أو يسيب الشحنة ترجع. `readFailed` بتخلي الشاشة تقول إنها مش قادرة تقرا، مش إنها قرأت ولا حاجة.
  const readFailed = "error" in read && Boolean((read as { error?: { message?: string } | null }).error);
  const orders = (read.data ?? []) as OrderRow[];

  const field: React.CSSProperties = {
    minHeight: 46,
    flex: 1,
    minWidth: 0,
    padding: "0 12px",
    borderRadius: theme.radius,
    border: `1px solid ${theme.line}`,
    background: theme.card,
    color: theme.ink,
    font: "inherit",
    fontFamily: theme.font,
    fontSize: 15,
  };

  return (
    <StoreFrame slug={slug} brand={brand} theme={theme} hasContact={store.hasContact} maxWidth={theme.maxWidth}>
      <StorePageTitle theme={theme} eyebrow="حسابك" title="طلباتي" />
      <p style={{ margin: "10px 0 0", color: theme.muted, fontSize: theme.body.size, lineHeight: 1.9 }}>
        اكتب الموبايل اللي طلبت بيه، وهنعرض طلباتك من المتجر ده. من غير حساب ومن غير كلمة سر.
      </p>

      <form action={storePath(slug, "orders")} method="get" style={{ display: "flex", gap: 8, paddingTop: 14, flexWrap: "wrap" }}>
        <input type="hidden" name="asked" value="1" />
        <input
          name="phone"
          defaultValue={phone}
          placeholder="01xxxxxxxxx"
          inputMode="tel"
          aria-label="رقم الموبايل"
          aria-invalid={refusal ? true : undefined}
          aria-describedby={refusal ? "phone-refusal" : undefined}
          autoFocus={refusal ? true : undefined}
          dir="rtl"
          lang="ar"          style={refusal ? { ...field, border: "1px solid var(--error-line, #b42318)" } : field}
        />
        <button
          type="submit"
          style={{
            minHeight: 46,
            padding: "0 18px",
            borderRadius: theme.radius,
            border: 0,
            background: theme.accent,
            color: theme.accentInk,
            font: "inherit",
            fontFamily: theme.font,
            fontWeight: 700,
            fontSize: 15,
            cursor: "pointer",
          }}
        >
          اعرض طلباتي
        </button>
        {refusal ? (
          <p id="phone-refusal" role="alert" style={{ margin: 0, flexBasis: "100%", color: "var(--error-text, #b42318)", fontSize: 14, lineHeight: 1.8 }}>
            {refusal}
          </p>
        ) : null}
      </form>

      {valid ? (
        readFailed ? (
          <p role="alert" data-orders-read-failed style={{ margin: "18px 0 0", fontSize: 14, color: "var(--error-text, #b42318)", lineHeight: 1.9 }}>
            مش قادرين نجيب طلباتك دلوقتي — جرّب تاني بعد شوية. لو محتاج تعرف حالة شحنتك حالًا، كلّمنا على واتساب من صفحة «تواصل».
          </p>
        ) : orders.length === 0 ? (
          <p style={{ margin: "18px 0 0", fontSize: 14, color: theme.muted, lineHeight: 1.9 }}>
            مفيش طلبات بالرقم ده عندنا. راجع الرقم، أو كلّمنا على واتساب من صفحة «تواصل».
          </p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: "18px 0 0", display: "grid", gap: 10 }}>
            {orders.map((order) => (
              <li key={order.id} style={{ border: `1px solid ${theme.line}`, borderRadius: theme.radius, background: theme.card, padding: 14, display: "grid", gap: 6 }}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline" }}>
                  <strong style={{ fontSize: 14 }}>{order.order_no === null ? "طلب من غير رقم" : `طلب #${order.order_no}`}</strong>
                  <span style={{ fontSize: 13, color: theme.muted }}>{storeDate(order.created_at) || "—"}</span>
                </div>
                <span style={{ fontSize: 13, color: theme.ink, fontWeight: 700 }}>{STATUS_LABELS[order.status as keyof typeof STATUS_LABELS] ?? "قيد المتابعة"}</span>
                {order.bundle ? <span style={{ fontSize: 13, color: theme.muted, lineHeight: 1.8 }}>{order.bundle}</span> : null}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13, color: theme.muted }}>{order.governorate ?? ""}{order.total === null ? "" : ` · ${egp(order.total, money)}`}</span>
                  <Link href={storePath(slug, "track")} style={{ fontSize: 13, fontWeight: 700, color: theme.accent, textDecoration: "none" }}>
                    تتبّع الطلب
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : null}

      <div style={{ padding: `${sectionPad(false)} 0 ${sectionPad(true)}`, fontSize: 12, color: theme.muted, lineHeight: 1.9 }}>
        بنعرض رقم الطلب وحالته والمنتجات — مش العنوان الكامل. لو محتاج تعدّل عنوان، كلّمنا.
      </div>
    </StoreFrame>
  );
}
