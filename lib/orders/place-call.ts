// نداء `order_place` من الراوت: مفتاح الخدمة + `p_visitor => true` + `p_ip` من الحافة.
//
// **ليه مفتاح الخدمة:** `0321` بتمنع `anon` من تنفيذ الدالة (كان أي حد يزوّر `p_ip` ويناديها مباشرة).
//
// **وليه `p_visitor => true`:** بمفتاح الخدمة الدالة بتدخل فرع «التاجر المميّز» وبتتخطى كل حمايات
// الزائر — إعادة حساب السعر من `store_products`، ملكية المنتج، حد الموبايل، تصفير `archived_at`/`order_no`،
// تثبيت `shipping`/`fee`، وربط العملة. من غير `p_visitor` أي حد يبعت سعر 1 على منتج بـ250 ويتقبل.
//
// **والـfallback:** لو القاعدة لسه على النسخة القديمة من الدالة (باراميتر واحد)، النداء بيرجع
// `PGRST202`/`42883` — فبنعيده بالشكل القديم. كده الشحنة تشتغل قبل التطبيق وبعده، والأوردر مايقفش.
import { runWriter } from "@/lib/runs/bookkeeping";

export type PlaceReply = { data: unknown; error: { code?: string; message?: string; details?: string | null; hint?: string | null } | null };

/** العمود اللي الكود بيكتبه لسه مش على القاعدة — القاعدة والريبو ماشيين بسرعتين. */
const MISSING_COLUMN = (error: PlaceReply["error"]): boolean =>
  Boolean(error) &&
  (error?.code === "42703" || /column .*idempotency_|idempotency_.* does not exist/i.test(error?.message ?? ""));

const MISSING_FUNCTION = (error: PlaceReply["error"]): boolean =>
  Boolean(error) &&
  (error?.code === "PGRST202" ||
    error?.code === "42883" ||
    /could not find the function|function .* does not exist|no function matches/i.test(error?.message ?? ""));

export async function callOrderPlace(args: {
  row: Record<string, unknown>;
  lines?: unknown[] | null;
  /** IP العميل من حافة Cloudflare — مش من جسم الطلب. */
  ip?: string | null;
}): Promise<PlaceReply> {
  const db = runWriter();
  const full: Record<string, unknown> = { p_row: args.row, p_visitor: true };
  if (args.lines) full.p_lines = args.lines;
  if (args.ip) full.p_ip = args.ip;

  const first = (await db.rpc("order_place", full)) as PlaceReply;
  // العمود مش على القاعدة بعد (0387 متكومّت ومتطبّقش): الأوردر بيسقط 500 على عمود ناقص، والعميل
  // بيدوس «أكّد» ومش بيعرف حاجة. القراءة بتقول الكود والرسالة صريحين، فبنعيد الكتابة **بلا أعمدة
  // مفتاح التكرار** ونسجل بصوت عالي. الأوردر بيتسجل، والحماية بتقل مؤقتًا — وده مكتوب، مش مخفي.
  if (MISSING_COLUMN(first.error)) {
    console.warn(
      "[order_place] 42703: أعمدة مفتاح التكرار لسه مش على القاعدة — الأوردر بيتكتب بدونها. " +
        "الميجريشن 0387 هو اللي بيقفل ده، ولحد ما يتطبق الحماية من التكرار أقل. " +
        String(first.error?.message ?? ""),
    );
    const bare: Record<string, unknown> = { ...args.row };
    for (const key of Object.keys(bare)) if (key.startsWith("idempotency_")) delete bare[key];
    const retried: Record<string, unknown> = { p_row: bare, p_visitor: true };
    if (args.lines) retried.p_lines = args.lines;
    if (args.ip) retried.p_ip = args.ip;
    return (await db.rpc("order_place", retried)) as PlaceReply;
  }
  if (!MISSING_FUNCTION(first.error)) return first;

  // القاعدة لسه على النسخة القديمة: نفس النداء بالشكل اللي كانت بتقبله.
  console.warn("order_place: the new signature is not on the database yet — calling the old one", first.error?.message);
  const legacy: Record<string, unknown> = { p_row: args.row };
  if (args.lines) legacy.p_lines = args.lines;
  return (await db.rpc("order_place", legacy)) as PlaceReply;
}
