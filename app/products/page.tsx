"use client";
// The products screen: what the store actually holds, with its price and its picture.
//
// It reads the table with the signed-in session, so row-level security decides which products are
// here — the merchant's own, never another store's. A product with no price says so: that is the row
// she has to fix, and hiding it would leave her wondering why its page cannot take orders.
//
// A product is written here, not only read: «منتج جديد» adds one, a row opens the same form to change
// it, «نسخ» makes a hidden copy to edit, and a product she stops selling is switched off rather than
// deleted — its page and its old orders still have to say what it was.
import { likeContains } from "@/lib/search/like";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Skeleton, Toast } from "../../components/ui/kit";
import { useTeamRole } from "../../lib/auth/role";
import VariantsEditor from "./variants-editor";
import { ProductTags } from "./product-tags";
import { isLowStock, lowStockLine } from "@/lib/products/low-stock";
import { normalizeImages } from "@/lib/products/images";
import ProductForm, { type FormProduct, type SavedProduct } from "./product-form";
import { egp } from "../../lib/store/money";
import { parseMoney } from "@/lib/store/price";
import { DEFAULT_CURRENCY, readStoreOptions } from "@/lib/store/store-options";
import { SafeRender } from "@/components/ui/safe-render";
import { ProductUpsells } from "@/components/product-upsells";
import { supabase } from "@/lib/supabase";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { humanError, humanWriteError, noteTone } from "@/lib/ui/error-text";

type Row = {
  id: string;
  name: string;
  price: number | null;
  sale_price: number | null;
  currency: string | null;
  image_url: string | null;
  active: boolean;
  /** A product that left the catalogue. The row stays for the orders that name it. */
  deleted_at: string | null;
  workspace_id: string;
  collection: string | null;
  description: string | null;
  images: string[] | null;
  low_stock_at: number | null;
  image_alt: string | null;
  stock: number | null;
  /** The merchant's own filing on the product (migration 0190). Not shown on the storefront. */
  tags: string[] | null;
};

const asForm = (row: Row): FormProduct => ({
  id: row.id,
  name: row.name,
  price: row.price,
  salePrice: row.sale_price,
  currency: row.currency,
  imageUrl: row.image_url,
  active: row.active,
  collection: row.collection,
  description: row.description,
  images: normalizeImages(row.images),
  imageAlt: row.image_alt ?? null,
  lowStockAt: row.low_stock_at,
  stock: row.stock ?? null,
});

function ProductsPage() {
  const router = useRouter();
  const params = useSearchParams();
  // The filter lives in the URL: a merchant who filtered to «بلا سعر» can send that link to whoever
  // fills the prices, and a refresh does not silently drop the filter.
  const query = params.get("q") ?? "";
  const status = params.get("status") ?? "";
  const min = params.get("min") ?? "";
  const max = params.get("max") ?? "";
  const collection = params.get("collection") ?? "";
  // A tag is the second way to cut the catalogue: a product keeps its collection and still shows up
  // under «هدايا». Same rule as the other filters — the choice rides in the link.
  const tag = params.get("tag") ?? "";
  // «تحت الحد» فلتر بيتحسب في القاعدة (عمود `low_stock`)، مش في المتصفح: العدّ فوق القايمة لازم يبقى
  // عدّ اللي تحت الحد، مش عدّ المنتجات.
  const low = params.get("low") ?? "";
  const filtered = Boolean(query || status || min || max || collection || tag || low);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value.trim()) next.set(key, value.trim());
    else next.delete(key);
    const search = next.toString();
    router.replace(search ? `/products/?${search}` : "/products/", { scroll: false });
  };
  const clearFilters = () => router.replace("/products/", { scroll: false });

  const [rows, setRows] = useState<Row[]>([]);
  // عدد القاعدة الحقيقي. `null` = مش معروف (القراية مارجّعتش عدّ)، والشاشة بتقول كده بدل ما تخمّن.
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  // فلتر في الشاشة والقاعدة لسه ماعندهاش العمود: القايمة كلها معروضة، والسبب مكتوب فوقها.
  const [filterNote, setFilterNote] = useState<string | null>(null);
  // Which product's options are open. One at a time: a page of twelve expanded editors is a page nobody
  // can read, and the merchant is editing one product anyway.
  const [openId, setOpenId] = useState<string | null>(null);
  // The product waiting on a delete confirmation. A native confirm() is not a step a screen can show,
  // so the question is a dialog with the product's own name in it.
  const [deleting, setDeleting] = useState<Row | null>(null);
  // «أوبريدر» moves orders; the catalogue is the manager's. The button is hidden rather than left to
  // fail at the database.
  // The catalogue is guarded by `is_workspace_editor()` in the database: owner and editor both write
  // products. `canManage` (owner only) is for people and settings, not for this screen.
  // The workspace this screen is looking at, resolved the way every other screen resolves it — never from
  // the products themselves. It used to read `rows[0]?.workspace_id`, so a merchant with no products had
  // no workspace, and no workspace meant «viewer»: the permission that guards the catalogue was derived
  // from the catalogue, and the first product could never be created. It also meant a merchant whose list
  // happened to start with another store's row was checked against that store.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  // The role's own sentence per state (checking · no session · no shop · read failed · no membership),
  // so a button that is closed while the role is being read says that, not «مش مسموح».
  const { canEdit: canManage, loading: roleLoading, message: roleMessage } = useTeamRole(workspaceId);
  const roleWhy = roleMessage ?? "الدور بتاعك مش بيسمح بتعديل الكتالوج";
  // سبب الزرار المقفول مايكونش `null`: الرسالة بتبقى فاضية لما الدور جاهز ومشاهد، والزرار بيقفل ساعتها.
  const writeWhy = roleLoading || !canManage ? roleWhy : undefined;
  // The form: null when closed, a product when editing, and an empty draft when adding.
  const [formOpen, setFormOpen] = useState(false);
  // Which product's linked products are open. Null is closed.
  const [upsellTarget, setUpsellTarget] = useState<Row | null>(null);
  const [formTarget, setFormTarget] = useState<FormProduct | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // تصدير المنتجات: الملف بيتحمّل من الراوت بجلسة المستخدم — مش من قراية في المتصفح، عشان الأعمدة
  // تطلع من نفس مصدر الاستيراد.
  const [exporting, setExporting] = useState(false);
  // تأكيد الحفظ والمسح. البانر فوق الصفحة بيتقري لو إنت واقف فوقها؛ اللي بيحفظ من نص القايمة كان
  // بيشوف الديالوج بيقفل وبس، ومش عارف إذا الحفظ نجح ولا لأ. التوست بيوصل معاه.
  const [toast, setToast] = useState<string | null>(null);
  // The products in the list that are sold in options: their count lives on the options, and the form
  // must not offer a second one.
  const [withOptions, setWithOptions] = useState<Set<string>>(new Set());
  // The shop's own currency, read from the store page the way the storefront reads it. A new product used
  // to be created with an empty currency and the route filled it with «ج.م», which the column's check
  // (`^[A-Z]{3}$`) refuses — the product never saved and the merchant read a banner about her data.
  const [storeCurrency, setStoreCurrency] = useState<string>(DEFAULT_CURRENCY);

  const load = useCallback(async () => {
    // Nothing is read before the workspace is known. The list used to have no `workspace_id` filter at all,
    // so an account in two workspaces saw one catalogue made of both — «33 منتج» where 32 belonged to one
    // shop and 1 to another. The write always went to the active workspace; the read now does too.
    if (!workspaceId) return;
    // The filter is a query, not a filter over the page: a shop with 400 products would otherwise
    // search only the first 60 it happened to load.
    // `tags` وصل مع مايغريشن `0331`، والكود بيوصل قبلها أحيانًا. عمود مش موجود مايكسرش الشاشة:
    // الاستعلام بيتكرر من غيره، والقايمة بتشتغل — الوسوم بس هي اللي تبقى فاضية لحد المايجريشن.
    const COLUMNS = "id,name,price,sale_price,currency,image_url,image_alt,active,workspace_id,collection,description,images,low_stock_at,stock,deleted_at";
    const COLUMNS_WITH_TAGS = `${COLUMNS},tags`;
    // الطبقة الأخيرة: بلا `image_alt` (ميجريشن `0441`) وبلا `low_stock` (ميجريشن `0440`). العمود اللي
    // لسه ماتطبقش على القاعدة مايمنعش الشاشة من الفتح — والفلتر اللي بيسقط بيتقال، مش بيسكت.
    const COLUMNS_BASE = "id,name,price,sale_price,currency,image_url,active,workspace_id,collection,description,images,low_stock_at,stock,deleted_at";
    // `count: "exact"` على نفس الفلاتر: العدد اللي الشاشة بتقوله هو عدد القاعدة، مش عدد الصفوف اللي
    // النداء جابهم. متجر فيه 1000 منتج كان بيقرا «200 منتج» ويسكت — والـ200 هي سقف النداء.
    const buildRequest = (columns: string) =>
      supabase().from("store_products").select(columns, { count: "exact" }).eq("workspace_id", workspaceId);
    // البحث نص كامل بالعربي (`store_search_products`): بيقرا الاسم والوصف، بيجذّر الكلمة («الهديه»
    // بتلاقي «بالهدية»، و«الالعاب» بتلاقي «الألعاب»)، ويرجّع الـid مرتبة بـts_rank — يعني بالأقرب
    // للكلمة، مش أبجديًا. لو الدالة لسه ماوصلتش للقاعدة، البحث بيرجع للـilike القديم بدل ما الشاشة تقع.
    let searchIds: string[] | null = null;
    if (query.trim()) {
      const hits = await supabase().rpc("store_search_products", {
        p_workspace_id: workspaceId,
        p_query: query.trim(),
        p_limit: 200,
      });
      if (!hits.error) searchIds = ((hits.data ?? []) as Array<{ id: string }>).map((row) => row.id).filter(Boolean);
    }
    // نتيجة فاضية نتيجة، مش استعلام بلا فلتر: `.in("id", [])` مش نداء صحيح، والقايمة كلها
    // هتظهر لو الفلتر اتسقط — وده أسوأ من «مفيش نتايج».
    if (searchIds && !searchIds.length) {
      setRows([]);
      setTotalCount(0);
      setWithOptions(new Set());
      setState("ready");
      return;
    }
    let request = buildRequest(COLUMNS_WITH_TAGS);
    const applySearch = (target: typeof request): typeof request =>
      searchIds ? target.in("id", searchIds) : query.trim() ? target.ilike("name", likeContains(query)) : target;
    // An archived product is out of the catalogue but still in the database, because orders, movements and
    // reviews name it. The list leaves it out unless the merchant asks for it: «المؤرشف» is the one filter
    // that reads it, and the only place it comes back from.
    request = status === "archived" ? request.not("deleted_at", "is", null) : request.is("deleted_at", null);
    if (status === "active") request = request.eq("active", true);
    if (status === "inactive") request = request.eq("active", false);
    if (collection) request = request.eq("collection", collection);
    // `contains` and not `eq`: the column is the list of tags the product carries, and the question is
    // «is this tag one of them».
    if (tag) request = request.contains("tags", [tag]);
    if (low === "1") request = request.eq("low_stock", true);
    // The filter boxes take the same spellings as the price field: «1,200» is 1200.
    const minValue = min.trim() ? parseMoney(min) : null;
    const maxValue = max.trim() ? parseMoney(max) : null;
    if (minValue !== null) request = request.gte("price", minValue);
    if (maxValue !== null) request = request.lte("price", maxValue);
    request = applySearch(request);
    let read = await request.order("name").limit(200);
    if (read.error && /tags|low_stock/i.test(read.error.message ?? "") && /does not exist|42703|schema cache/i.test(read.error.message ?? "")) {
      // نفس الفلاتر، من غير العمود الجديد. فلتر «تحت الحد» بيسقط مع العمود: عمود مش موجود مايتفلترش
      // عليه، والأمانة إن القايمة ترجع كاملة بدل ما الشاشة تقول «مفيش منتجات».
      let retry = buildRequest(COLUMNS);
      retry = status === "archived" ? retry.not("deleted_at", "is", null) : retry.is("deleted_at", null);
      if (status === "active") retry = retry.eq("active", true);
      if (status === "inactive") retry = retry.eq("active", false);
      if (collection) retry = retry.eq("collection", collection);
      if (minValue !== null) retry = retry.gte("price", minValue);
      if (maxValue !== null) retry = retry.lte("price", maxValue);
      retry = applySearch(retry);
      read = await retry.order("name").limit(200);
      if (read.error) {
        let base = buildRequest(COLUMNS_BASE);
        base = status === "archived" ? base.not("deleted_at", "is", null) : base.is("deleted_at", null);
        if (status === "active") base = base.eq("active", true);
        if (status === "inactive") base = base.eq("active", false);
        if (collection) base = base.eq("collection", collection);
        if (minValue !== null) base = base.gte("price", minValue);
        if (maxValue !== null) base = base.lte("price", maxValue);
        base = applySearch(base);
        read = await base.order("name").limit(200);
        // الفلترين اللي سقطوا بيتقالوا: «تحت الحد» و«الوسم» مش موجودين في القاعدة لسه.
        if (!read.error) setFilterNote("فلتر «تحت الحد» والوسوم محتاجين تحديث القاعدة — القايمة كلها معروضة.");
      }
    }
    if (read.error) {
      // فشل قراية مش «0 منتج»: الصمت هنا بيخلي التاجر يفتكر إنه فقد كل منتجاته.
      setError(humanError(read.error, "مقدرناش نحمّل المنتجات — جرّب تاني."));
      setState("error");
      return;
    }
    const listed = (read.data ?? []) as unknown as Row[];
    // الترتيب اللي الشاشة بتعرضه هو ترتيب الدالة (الأقرب للكلمة). القايمة اتقرت بالـid فترتيبها
    // جاي من النداء مش من الاسم — وإلا البحث كان رجع للأبجدي من غير ما حد ياخد باله.
    const rank = new Map((searchIds ?? []).map((id, index) => [id, index]));
    const ordered = rank.size ? [...listed].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)) : listed;
    setRows(ordered);
    setTotalCount(typeof read.count === "number" ? read.count : null);
    // One read for the shop's currency, tolerated: without it the form still saves, in the default.
    const storeRead = await supabase()
      .from("landing_pages")
      .select("body")
      .eq("workspace_id", workspaceId)
      .not("body->>slug", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!storeRead.error) {
      const body = (storeRead.data as { body?: { options?: unknown } } | null)?.body ?? null;
      setStoreCurrency(readStoreOptions(body?.options).currency);
    }
    // Which of these products are sold in options. The quick edit from this list opened the form without
    // it, so a product with options offered a «الكمية» field, the merchant typed a number, the route
    // dropped it (an option owns the count) and the screen said «اتعدّل» — a number that was never saved.
    // One read for the whole page, not one per row.
    if (ordered.length) {
      const options = await supabase().from("store_variants").select("product_id").in("product_id", ordered.map((row) => row.id));
      if (!options.error) {
        setWithOptions(new Set(((options.data ?? []) as Array<{ product_id: string | null }>).map((row) => row.product_id ?? "").filter(Boolean)));
      }
    } else {
      setWithOptions(new Set());
    }
    setState("ready");
  }, [workspaceId, query, status, min, max, collection, tag, low]);

  const exportCsv = async () => {
    if (!workspaceId) {
      setNote("اختاري المتجر الأول — التصدير بيقرا منتجات مساحة واحدة.");
      return;
    }
    setExporting(true);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      const reply = await fetch(`/api/products/export?workspace=${encodeURIComponent(workspaceId)}`, {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
      if (!reply.ok) {
        setNote("التصدير ماقدرش يشتغل — جرّبي تاني.");
        return;
      }
      const blob = await reply.blob();
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = `products-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(href);
      setNote("الملف اتصدّر — عدّليه وارجعيه من «استيراد CSV».");
    } catch {
      setNote("التصدير ماقدرش يشتغل — جرّبي تاني.");
    } finally {
      setExporting(false);
    }
  };

  // The active workspace, read once from the memberships — the same source /settings and /team use. Both the
  // read above and the role hang off it, so a workspace switch changes the catalogue, not only the writes.
  useEffect(() => {
    void (async () => {
      const { rows: workspaces } = await listWorkspaces(supabase() as unknown as Parameters<typeof listWorkspaces>[0]);
      setWorkspaceId(pickActive(workspaces, chosenWorkspace()));
    })();
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // One call for the two row actions that are not the form: a hidden copy, and switching a product on
  // or off. Both go through the same route the form uses, so a row written here is a row written the
  // same way everywhere.
  const call = async (payload: Record<string, unknown>, rowId: string, done: (saved: SavedProduct) => string) => {
    setRowBusy(rowId);
    setNote(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/products/save", {
        method: "POST",
        // The shop the person picked, said out loud: the route refuses to guess between two shops.
        headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...(workspaceId ? { "x-workspace-id": workspaceId } : {}) },
        body: JSON.stringify(payload),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; product?: SavedProduct; message?: string };
      if (!reply.ok || !body.ok || !body.product) {
        setNote(body.message ?? "الحفظ فشل.");
        return;
      }
      // كل مسار بيحفظ منتج بيقول إنه حفظ — مش المودال بس. التعديل السريع من الصف (إخفاء/تشغيل)
      // كان بيسيب البانر فوق الصفحة، واللي واقف عند الصف مايشوفهوش.
      const sentence = done(body.product);
      setNote(sentence);
      setToast(sentence);
      await load();
    } catch (caught) {
      // A dead fetch used to escape this block: the spinner cleared and the screen said nothing, so a
      // merchant who pressed save twice on a cut connection saw two silent presses.
      setNote(`الحفظ فشل: ${humanWriteError(caught)}`);
    } finally {
      setRowBusy(null);
    }
  };

  // A product is archived, never deleted: it has a page and old orders that have to keep saying what
  // they sold. The call answers with a sentence, and the row stays in the database with `active = false`.
  const archive = async (product: Row) => {
    setRowBusy(product.id);
    setNote(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/products/save", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...(workspaceId ? { "x-workspace-id": workspaceId } : {}) },
        body: JSON.stringify({ action: "archive", id: product.id }),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      const sentence = body.ok ? body.message ?? "المنتج اتأرشف — خرج من المتجر ومن القايمة، وسجله وأوردراته محفوظة." : body.message ?? "المنتج ماتأرشفش — جرّب تاني بعد شوية.";
      setNote(sentence);
      if (body.ok) setToast("المنتج اتمسح من القايمة — سجله وأوردراته محفوظة.");
      if (body.ok) await load();
    } catch (caught) {
      setNote(`الأرشفة مامشيتش: ${humanWriteError(caught)}`);
    } finally {
      setRowBusy(null);
      setDeleting(null);
    }
  };

  // The way back from «المؤرشف». The route answers with a sentence; the row comes back stopped so a
  // product never reappears in the shop on its own.
  const restore = async (product: Row) => {
    setRowBusy(product.id);
    setNote(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/products/save", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...(workspaceId ? { "x-workspace-id": workspaceId } : {}) },
        body: JSON.stringify({ action: "restore", id: product.id }),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      const sentence = body.ok ? body.message ?? "المنتج رجع للقايمة — لسه موقوف." : body.message ?? "المنتج ماترجّعش — جرّب تاني بعد شوية.";
      setNote(sentence);
      if (body.ok) setToast("المنتج رجع للقايمة — لسه موقوف.");
      if (body.ok) await load();
    } catch (caught) {
      setNote(`الرجوع مامشيش: ${humanWriteError(caught)}`);
    } finally {
      setRowBusy(null);
    }
  };

  const collections = [...new Set(rows.map((row) => row.collection).filter((value): value is string => Boolean(value && value.trim())))].sort();
  // The tags that are on the products this read returned. Same shape as the collections above, so the
  // two filters behave the same way when a filter is already on.
  const allTags = [...new Set(rows.flatMap((row) => (Array.isArray(row.tags) ? row.tags : [])))].sort();
  const withPrice = rows.filter((row) => row.price !== null).length;
  return (
    <Shell title="المنتجات">
      <PageHeader
        eyebrow="الكتالوج"
        title="المنتجات"
        description="المنتجات اللي المتجر بيبيعها: اسمها وسعرها وصورتها ومجموعتها وخياراتها."
        actions={
          // الزرار بيظهر بس للي من حقه يكتب: زرار مقفول بيوعد بفعل مش موجود، والمشاهد بيلاقي نفسه
          // بيدوس على حاجة ممنوعة على القاعدة. الإخفاء مش التعطيل — والسبب مكتوب في البانر تحت.
          roleLoading || !canManage ? undefined : (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
              {/* الاستيراد بيضيف منتجات كتير مرة واحدة، فمكانه جنب «منتج جديد» — وإلا التاجر بيدوّر
                  عليه ومابيلاقيهوش ويفضل يضيف 120 منتج بإيده. */}
              <Button href="/products/import" kind="secondary" size="sm">استيراد CSV</Button>
              {/* التصدير جنب الاستيراد: نفس الملف اللي بيطلع من هنا بيرجع يدخل من هناك بعد التعديل. */}
              <Button kind="secondary" size="sm" loading={exporting} onClick={() => void exportCsv()}>تصدير CSV</Button>
              <Button
                size="sm"
                onClick={() => {
                  setFormTarget(null);
                  setFormOpen(true);
                }}
              >
                منتج جديد
              </Button>
            </div>
          )
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Badge tone="neutral">
            {state === "loading" ? "بنقرا…" : totalCount === null ? `${rows.length} منتج (العدد الكلي مش معروف)` : `${totalCount.toLocaleString("en-US")} منتج`}
          </Badge>
          {/* القايمة بتعرض أول 200 صف؛ لو العدد أكبر، الشاشة بتقول «من كام» بدل ما تسكت على القص. */}
          {state === "ready" && totalCount !== null && totalCount > rows.length ? (
            <Badge tone="warning" >معروض {rows.length} من {totalCount.toLocaleString("en-US")} — ضيّق بالبحث أو الفلتر</Badge>
          ) : null}
          {state === "ready" ? <Badge tone="success">{withPrice} بسعر مسجّل</Badge> : null}
          {state === "ready" && rows.length - withPrice > 0 ? <Badge tone="warning">{rows.length - withPrice} بلا سعر — مش هينفع يتطلب</Badge> : null}
          {state === "ready" ? <Badge tone="info">{collections.length ? `${collections.length} مجموعة` : "مفيش مجموعات لسه"}</Badge> : null}
        </div>

        <Card title="فلتر" description="الفلتر محفوظ في اللينك — انسخي العنوان وابعته لحد تاني، أو ارجعي ليه بعد التحديث.">
          <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", alignItems: "end" }}>
            <Input label="بحث" value={query} onChange={(next) => setParam("q", next)} placeholder="اسم المنتج أو الوصف" />
            <Select
              label="الحالة"
              value={status}
              onChange={(next) => setParam("status", next)}
              options={[
                { value: "", label: "الكل" },
                { value: "active", label: "معروض في المتجر" },
                { value: "inactive", label: "موقوف" },
                { value: "archived", label: "المؤرشف" },
              ]}
            />
            <Input label="أقل سعر" value={min} onChange={(next) => setParam("min", next)} placeholder="مثال: 0" inputMode="numeric" />
            <Input label="أعلى سعر" value={max} onChange={(next) => setParam("max", next)} placeholder="بلا حد" inputMode="numeric" />
            <Select
              label="المجموعة"
              value={collection}
              onChange={(next) => setParam("collection", next)}
              options={[{ value: "", label: "الكل" }, ...collections.map((name) => ({ value: name, label: name }))]}
            />
            <Select
              label="الوسم"
              value={tag}
              onChange={(next) => setParam("tag", next)}
              options={[{ value: "", label: "الكل" }, ...allTags.map((name) => ({ value: name, label: name }))]}
            />
            <Select
              label="المخزون"
              value={low}
              onChange={(next) => setParam("low", next)}
              options={[
                { value: "", label: "الكل" },
                { value: "1", label: "تحت الحد" },
              ]}
            />
            <Button kind="secondary" onClick={clearFilters} disabled={!filtered}>امسحي الفلتر</Button>
          </div>
        </Card>

        {filterNote ? (
          <Banner tone="warning" title="فلتر مش متاح دلوقتي">
            <span>{filterNote}</span>
          </Banner>
        ) : null}

        {state === "error" ? (
          <Banner tone="error" title="قراية المنتجات فشلت">
            {/* «جرّب تاني» بلا زرار كلام من غير فعل: الزرار بيعيد القراية فعلًا. */}
            <div style={{ display: "grid", gap: 8 }}>
              <span>{error}</span>
              <span>
                <Button why={writeWhy} disabled={roleLoading || !canManage}
                  kind="secondary"
                  onClick={() => {
                    setState("loading");
                    setError(null);
                    void load();
                  }}
                >
                  جرّب تاني
                </Button>
              </span>
            </div>
          </Banner>
        ) : null}
        {/* الإجراءات بتظهر للي من حقه بس؛ والمشاهد بيعرف ليه من البانر تحت.
            موجودين ومقفولين عليه، بدل ما يستنتج إن المنتج مافيهوش الحاجات دي. */}
        {roleLoading || canManage ? null : <Banner tone="info" title="دورك مشاهد — الكتالوج بيتقرا بس">{roleWhy} أزرار التعديل والأرشفة مابتظهرش لدورك؛ لو محتاجها، خلّي المالك يرفع دورك.</Banner>}
        {/* Sticky: the save buttons sit far down the list, and a note at the top of the page was a screen away
            from the button that caused it. */}
        {note ? <Banner sticky tone={noteTone(note)} onClose={() => setNote(null)}>{note}</Banner> : null}
        {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}

        {state === "loading" ? (
          <Card title="بنقرا المنتجات">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={14} width="45%" />
              <Skeleton />
              <Skeleton width="75%" />
            </div>
          </Card>
        ) : null}

        {state === "ready" && !rows.length && filtered ? (
          <Card>
            <EmptyState
              art="products"
              title="مفيش منتج بالفلتر ده"
              description="مفيش منتج مطابق للاسم أو الحالة أو السعر اللي اخترتيه. امسحي الفلتر تشوفي كل المنتجات."
              action={<Button size="sm" onClick={clearFilters}>امسحي الفلتر</Button>}
            />
          </Card>
        ) : null}

        {state === "ready" && !rows.length && !filtered ? (
          <Card>
            <EmptyState
              art="products"
              title="مفيش منتجات لسه"
              description="أضيفي أول منتج بالاسم والسعر والصورة، أو زامني المتجر من البراند برين."
              action={
                roleLoading || !canManage ? undefined : (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                    <Button
                      size="sm"
                      onClick={() => {
                        setFormTarget(null);
                        setFormOpen(true);
                      }}
                    >
                      منتج جديد
                    </Button>
                  </div>
                )
              }
            />
          </Card>
        ) : null}

        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-3)" }}>
          {rows.map((product) => (
            <li
              key={product.id}
              className="kit-card"
              style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", boxShadow: "var(--shadow-card)", padding: "var(--space-4)" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                {product.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.image_url} alt={product.name} style={{ width: 72, height: 72, objectFit: "cover", borderRadius: "var(--radius-field)", display: "block", border: "1px solid var(--border-hair)", background: "var(--surface-sunken)" }} />
                ) : (
                  <span aria-hidden="true" style={{ width: 72, height: 72, borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", border: "1px solid var(--border-hair)" }} />
                )}
                <span style={{ flex: 1, minWidth: 0, fontFamily: "var(--font-heading)", fontSize: "var(--text-base)", fontWeight: 600, lineHeight: 1.4, color: "var(--text-primary)" }}>{product.name}</span>
                <span style={{ fontFamily: "var(--font-heading)", fontSize: "var(--text-base)", fontWeight: 700, color: product.price === null ? "var(--text-muted)" : "var(--text-primary)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {product.price === null ? "بلا سعر" : egp(product.price, product.currency ?? "EGP")}
                </span>
                <Badge tone={product.deleted_at ? "neutral" : product.active ? "success" : "neutral"}>{product.deleted_at ? "مؤرشف" : product.active ? "ظاهر" : "موقوف"}</Badge>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                {product.collection ? <Badge tone="info">في «{product.collection}»</Badge> : <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>من غير مجموعة</span>}
                {/* التنبيه على الصف نفسه بنفس حكم الفلتر — منتج غير متتبَّع أو بلا حد مايتعلّمش. */}
                {isLowStock(product.stock, product.low_stock_at) ? <Badge tone="warning">{lowStockLine(product.stock as number, product.low_stock_at as number)}</Badge> : null}
              </div>

              <ProductTags
                productId={product.id}
                tags={Array.isArray(product.tags) ? product.tags : []}
                canEdit={canManage}
                onSaved={(next, message) => {
                  setNote(message);
                  // A saved tag is read back from the database rather than patched into the row: with a
                  // tag filter on, removing the tag that the list was filtered by has to take the row
                  // out of the list, and only a fresh read knows that.
                  if (next) void load();
                }}
              />

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                {/* الصف المؤرشف مالوش غير «رجّعه» — حالة المنتج بتحدد الإجراء، والصلاحية بتقفله. */}
                {/* المشاهد مايشوفش زرار تعديل خالص: الزرار المقفول بيوعد بفعل، والصلاحية مكتوبة في البانر. */}
                {product.deleted_at || roleLoading || !canManage ? null : (
                  <Button
                    kind="secondary"
                    size="sm"
                    onClick={() => {
                      setFormTarget(asForm(product));
                      setFormOpen(true);
                    }}
                  >
                    تعديل المنتج
                  </Button>
                )}
                {/* A product with an address of its own: a link the merchant can send, and a page she can
                    come back to. It used to exist only as a drawer inside this list. */}
                <Button why={writeWhy} disabled={roleLoading || !canManage} kind="tertiary" size="sm" href={`/products/${product.id}`} prefetch={false}>صفحة المنتج</Button>
                <Button why={writeWhy} disabled={roleLoading || !canManage} kind="secondary" size="sm" onClick={() => setUpsellTarget(product)}>
                  منتجات مرتبطة
                </Button>
                <Button why={writeWhy} disabled={roleLoading || !canManage} kind="secondary" size="sm" loading={rowBusy === product.id} onClick={() => void call({ action: "duplicate", id: product.id }, product.id, () => `عملنا نسخة من «${product.name}» — موقوفة لحد ما تعدّليها.`)}>
                  نسخ
                </Button>
                {/* An archived row is out of the catalogue: the only thing to do with it is bring it back.
                    «وقّفيه/شغّليه» on it would change a field nobody can see. */}
                {product.deleted_at ? (
                  <Button why={writeWhy} disabled={roleLoading || !canManage} kind="secondary" size="sm" loading={rowBusy === product.id} onClick={() => void restore(product)}>
                    رجّعه
                  </Button>
                ) : (
                  <Button why={writeWhy} disabled={roleLoading || !canManage}
                    kind="tertiary"
                    size="sm"
                    loading={rowBusy === product.id}
                    onClick={() =>
                      void call(
                        // One field, because one field is what this button changes. The rest of the row —
                        // description, gallery, count, threshold — is not in the payload and so is not
                        // written; echoing it here is what used to erase it.
                        { action: "update", id: product.id, product: { active: !product.active } },
                        product.id,
                        (saved) => (saved.active ? `«${saved.name}» بقى ظاهر في المتجر.` : `«${saved.name}» اتوقف — مش هيظهر في المتجر.`),
                      )
                    }
                  >
                    {product.active ? "وقّفيه" : "شغّليه"}
                  </Button>
                )}
                <Button why={writeWhy} disabled={roleLoading || !canManage} kind="secondary" size="sm" onClick={() => setOpenId(openId === product.id ? null : product.id)}>
                  {openId === product.id ? "اقفلي الخيارات" : "الخيارات"}
                </Button>
                {/* الأرشفة موجودة في كل دور ومقفولة للمشاهد: عنصر مخفي بيخلّي العضو يفتكر إن المنتج
                    مافيهوش أرشفة أصلاً، والسبب لازم يتقرا على الشاشة مش في `title`. */}
                {!product.deleted_at ? (
                  <Button kind="destructive" size="sm" disabled={roleLoading || !canManage} why={canManage ? undefined : roleWhy} onClick={() => setDeleting(product)}>
                    أرشفة
                  </Button>
                ) : null}
              </div>

              {openId === product.id ? <VariantsEditor productId={product.id} workspaceId={product.workspace_id} productPrice={product.price} /> : null}
            </li>
          ))}
        </ul>

        <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", margin: 0 }}>
          كل منتج ليه صفحة على المتجر، والخيارات (المقاسات/الألوان) ليها سعر ومخزون خاص بيها من «الخيارات».
          {" "}
          <strong>«موقوف»</strong> مش ظاهر في المتجر ولسه في القايمة — بترجّعه بـ«شغّليه».
          {" "}
          <strong>«مؤرشف»</strong> خرج من القايمة كمان — مابتلاقيهوش غير في فلتر «المؤرشف»، وبترجّعه بـ«رجّعه» فيرجع موقوف.
        </p>
      </div>

      <ProductUpsells
        open={upsellTarget !== null}
        product={upsellTarget ? { id: upsellTarget.id, name: upsellTarget.name } : null}
        products={rows.map((row) => ({ id: row.id, name: row.name, price: row.price }))}
        onClose={() => setUpsellTarget(null)}
      />

      <Modal
        open={deleting !== null}
        title="أرشفة المنتج"
        onClose={() => setDeleting(null)}
        footer={
          <>
            <Button kind="secondary" onClick={() => setDeleting(null)}>إلغاء</Button>
            <Button why={writeWhy} disabled={roleLoading || !canManage} kind="destructive" loading={deleting !== null && rowBusy === deleting.id} onClick={() => { if (deleting) void archive(deleting); }}>
              أيوه، أرشفه
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.9 }}>
          {`«${deleting?.name ?? ""}» هيختفي من المتجر ومن القايمة، وسجله وأوردراته هتفضل محفوظة زي ما هي. تلاقيه في فلتر «المؤرشف»، وترجّعه من هناك فيرجع موقوف لحد ما تشغّليه.`}
        </p>
      </Modal>

      {/* A dialog that throws while mounting used to look like a button that does nothing: the click
          ran, the form crashed, and the screen stayed exactly as it was. */}
      <SafeRender label="تعديل المنتج">
      <ProductForm
        open={formOpen}
        product={formTarget}
        collections={collections}
        hasOptions={formTarget ? withOptions.has(formTarget.id) : false}
        storeCurrency={storeCurrency}
        workspaceId={workspaceId}
        onClose={() => setFormOpen(false)}
        onSaved={(savedProduct, created) => {
          setFormOpen(false);
          setToast(created ? "المنتج اتضاف." : "المنتج اتعدّل.");
          setNote(
            `${created
              ? `«${savedProduct.name}» اتضاف${savedProduct.productUrl ? " — صفحته جاهزة على المتجر" : ""}.`
              : `«${savedProduct.name}» اتعدّل.`}${savedProduct.stockIgnored ? " الكمية اللي كتبتيها ماتحفظتش: المنتج ده بيتحرك من خياراته، وعدّلي كل خيار من جدول الخيارات." : ""}`,
          );
          void load();
        }}
      />
      </SafeRender>
    </Shell>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div style={{ height: 200 }} />}>
      <ProductsPage />
    </Suspense>
  );
}
