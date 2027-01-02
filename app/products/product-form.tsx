"use client";
// The form a merchant fills to add a product or change one.
//
// Every field here is a number or a name she owns, so the form does not tidy anything: an empty price
// stays empty (and the row says «بلا سعر»), a photo is optional, and a product she stops selling is
// switched off rather than deleted — the page that points at it must still be able to say what it was.
//
// The photo goes to the workspace's own storage folder first and comes back as a URL, so the product
// row holds a link that opens, not a file that only this browser can see.
import { useEffect, useRef, useState } from "react";
import { parseMoney } from "@/lib/store/price";
import { moneyState } from "@/lib/validation/money-field";
import { firstAmbiguousField, readMoneyInput } from "@/lib/products/money-fields";
import { priceColumns, priceFields } from "@/lib/products/price-columns";
import { moveImage } from "@/lib/products/image-order";
import { normalizeImages, type ProductImage } from "@/lib/products/images";
import { clipName, nameLengthState } from "@/lib/products/name-length";
import { DEFAULT_CURRENCY, isValidCurrency } from "@/lib/store/store-options";
import { Banner, Button, Field, Input, Modal, Select, Textarea } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { UploadRefused, progressLabel, uploadPhoto, type UploadProgress } from "@/lib/store/upload-photo";
import { useTeamRole } from "@/lib/auth/role";
import { ProductTags } from "./product-tags";

export type FormProduct = {
  id: string;
  name: string;
  price: number | null;
  salePrice: number | null;
  currency: string | null;
  imageUrl: string | null;
  /** اللي التاجر كتبه لوصف الصورة الأساسية — فاضي = `null`، والاسم بيتحسب وقت العرض. */
  imageAlt?: string | null;
  /** نسخة ٨٠٠px اللي الهيرو بيقراها على الموبايل، لو الصورة اترفعت بعد `0356`. */
  image800Url?: string | null;
  image390Url?: string | null;
  active: boolean;
  collection: string | null;
  sku?: string | null;
  description: string | null;
  images: ProductImage[];
  lowStockAt: number | null;
  /** What the shop has counted, or null when it does not count this product. */
  stock: number | null;
  /** تصنيفات التاجر نفسه على المنتج — مش بتظهر للعميل، وبتتفلتر بيها شاشة المنتجات. */
  tags?: string[] | null;
};

export type SavedProduct = {
  /** A quantity was sent and not written: the product is sold in options, and they own the count. */
  stockIgnored?: boolean;
  id: string;
  name: string;
  price: number | null;
  salePrice: number | null;
  displayedPrice: number | null;
  currency: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  collection: string | null;
  active: boolean;
  productUrl: string | null;
  description: string | null;
  images: string[];
  lowStockAt: number | null;
  stock: number | null;
  /** كود التاجر على المنتج — بيرجع في رد الحفظ عشان الشاشة تعرض اللي اتخزن. */
  sku?: string | null;
};

const amount = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

export default function ProductForm({
  open,
  product,
  collections,
  hasOptions = false,
  storeCurrency,
  workspaceId,
  onClose,
  onSaved,
}: {
  open: boolean;
  product: FormProduct | null;
  collections: string[];
  /** The product has options: the count lives on them, and this form does not write it. */
  hasOptions?: boolean;
  /** The shop's own currency. A new product is stamped with it, never with an empty value. */
  storeCurrency?: string | null;
  /**
   * The shop the screen has open, resolved from the workspace list — not the raw `mma_ws` cookie. The
   * cookie lives a year: on a browser that once held another account it named a workspace this person is
   * not in, the server refused with «مش لاقي المتجر ده على حسابك», and the form could not save a product
   * the screen was showing.
   */
  workspaceId?: string | null;
  onClose: () => void;
  onSaved: (saved: SavedProduct, created: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  // وصف الصورة الأساسية: فاضي = اسم المنتج وقت الرندر، مش اسم مخزّن.
  const [imageAlt, setImageAlt] = useState("");
  // نسخة ٨٠٠px بتمشي مع الصورة: بتترفع معاها، وبتتحفظ معاها، وبتتشال معاها. مصدر واحد للصورة.
  const [image800Url, setImage800Url] = useState<string | null>(null);
  const [image390Url, setImage390Url] = useState<string | null>(null);
  const [collection, setCollection] = useState("");
  // كود المنتج: بيظهر في الشاشة والاستيراد، وبيتحفظ في `store_products.sku`. الحقل مكانش موجود أصلًا،
  // فأي كود كان بيتكتب في CSV كان بيضيع.
  const [sku, setSku] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState<ProductImage[]>([]);
  const [lowStockAt, setLowStockAt] = useState("");
  // «الكمية» is the number the shop has counted. The switch is what makes the difference between a
  // product that is sold until it is counted and one that stops at zero.
  const [tracked, setTracked] = useState(true);
  const [stock, setStock] = useState("");
  const [active, setActive] = useState("1");
  // الوسوم ليها حفظ لوحدها (نفس مكوّن كارت الليستة)، فالفورم بيمسك آخر لستة محفوظة وبس.
  const [tags, setTags] = useState<string[]>([]);
  const [tagNote, setTagNote] = useState("");
  const { canEdit, loading: roleLoading } = useTeamRole(workspaceId ?? null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  // «بتحوّل…» ثم «بترفع… 40%» ثم رسالة الرفض — سطر واحد تحت الحقل، ومابيفضلش معلّق.
  const [uploadNote, setUploadNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  // A number the merchant typed that is not a number, said on its own field. «٣٤٩» و«1,200» إدخال عادي
  // في مصر — parseMoney بيقبلهم — والباقي بيتقال على الخانة نفسها بدل بانر فوق الفورم.
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const fileInput = useRef<HTMLInputElement | null>(null);
  const galleryInput = useRef<HTMLInputElement | null>(null);
  const [uploadingGallery, setUploadingGallery] = useState(false);

  // A fresh form each time it opens: the last product's price must never appear under a new name.
  useEffect(() => {
    if (!open) return;
    setName(product?.name ?? "");
    // نفس مابنج الحفظ بالعكس: «السعر» هو اللي بيتباع بيه، و«قبل الخصم» هو الأصلي.
    const fields = priceFields({ price: product?.price ?? null, salePrice: product?.salePrice ?? null });
    setPrice(fields.selling);
    setSalePrice(fields.list);
    setImageUrl(product?.imageUrl ?? "");
    setImageAlt(product?.imageAlt ?? "");
    setImage800Url(product?.image800Url ?? null);
    setImage390Url(product?.image390Url ?? null);
    setCollection(product?.collection ?? "");
    setSku(product?.sku ?? "");
    setDescription(product?.description ?? "");
    setImages(normalizeImages(product?.images));
    setLowStockAt(amount(product?.lowStockAt));
    // A product with options is not counted here at all: its count is the options', and the switch
    // would promise a number the shop does not sell from.
    setTracked(hasOptions ? false : product ? product.stock !== null : true);
    setStock(amount(product?.stock));
    setActive(product && !product.active ? "0" : "1");
    setTags(Array.isArray(product?.tags) ? product.tags : []);
    setTagNote("");
    setError(null);
  }, [open, product]);

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    setUploadNote("");
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      // التحويل WebP جودة 0.82 وأقصى ضلع 1600 جوه الـuploader قبل ما الملف يسيب الموبايل، والسيرفر
      // بيعيد الفحص بنفسه (النوع من البايتات، سقف 10 ميجا) — الشاشة مابتقررش بدل السيرفر.
      const photo = await uploadPhoto({
        file,
        token,
        workspaceId,
        onProgress: (progress: UploadProgress) => setUploadNote(progressLabel(progress)),
      });
      // الرابط القديم بيفضل في مكانه لحد ما الصورة الجديدة توصل: رفض مابيمسحش صورة موجودة.
      setImageUrl(photo.url);
      setImage800Url(photo.url800);
      setImage390Url(photo.url390);
    } catch (failure) {
      setError(failure instanceof UploadRefused ? failure.message : humanWriteError(failure, "الصورة مااترفعتش — جرّب ترفعها تاني."));
    } finally {
      setUploadNote("");
      setUploading(false);
    }
  };

  const uploadGallery = async (file: File) => {
    setUploadingGallery(true);
    setError(null);
    setUploadNote("");
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const photo = await uploadPhoto({
        file,
        token,
        workspaceId,
        onProgress: (progress: UploadProgress) => setUploadNote(progressLabel(progress)),
      });
      setImages((prev) => [...prev, { url: photo.url, alt: "", decorative: false }].slice(0, 5));
    } catch (failure) {
      setError(failure instanceof UploadRefused ? failure.message : humanWriteError(failure, "الصورة مااترفعتش — جرّب ترفعها تاني."));
    } finally {
      setUploadNote("");
      setUploadingGallery(false);
    }
  };

  const save = async () => {
    // A form that cannot reach the server must say so. Every exit below — validation, a refusal, a thrown
    // request — ends with a message and a button that is not stuck in «بيتحفظ».
    try {
      await saveInner();
    } catch (caught) {
      setError(humanError(caught, "الحفظ مامشيش — جرّب تاني."));
    }
  };

  const saveInner = async () => {
    setError(null);
    // Every numeric field goes through one parser before anything is sent: the Arabic-Indic digits and
    // the thousands separator are how a merchant in Egypt writes 349 and 1200, not a mistake.
    const problems: Record<string, string> = {};
    const numbers: Record<string, number | null> = {};
    const read = (key: string, label: string, raw: string) => {
      // رقم غامض (`1.200`) مابيتحفظش: السؤال تحت الحقل وزرار الحفظ مقفول، والحفظ نفسه بيقف هنا كمان
      // عشان مايبقاش فيه طريق تاني يعدّي بـ1.2 على منتج بـ1200.
      const result = readMoneyInput(raw, label);
      if (result.problem) {
        problems[key] = result.problem;
        return;
      }
      numbers[key] = result.value;
    };
    read("price", "السعر", price);
    read("salePrice", "قبل الخصم", salePrice);
    read("lowStockAt", "تنبيه المخزون", lowStockAt);
    if (!hasOptions && tracked) read("stock", "الكمية", stock);
    setFieldError(problems);
    // A field with a bad number stops the save before the request: the sentence is on the field, and
    // nothing is written from a form that still has a wrong number in it.
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/products/save", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...(workspaceId ? { "x-workspace-id": workspaceId } : {}) },
        body: JSON.stringify({
          action: product ? "update" : "create",
          id: product?.id,
          product: {
            name,
            // الحقلين دول بالمعنى مش بالعمود: «السعر» اللي بيتباع بيه بيحص في `sale_price`، و«قبل الخصم»
            // في `price` — عكس اللي كان، وده اللي كان بيرجّع `400 store_products_sale_not_above_price`.
            ...priceColumns({ selling: numbers.price ?? null, list: numbers.salePrice ?? null }),
            imageUrl,
            imageAlt,
            image800Url,
            image390Url,
            collection,
            sku,
            active: active === "1",
            // A currency is three Latin letters or it is nothing the database accepts
            // (`store_products_currency_check`, `^[A-Z]{3}$`). The form sent `null` on a new product and
            // the route filled it with «ج.م» — the insert was refused and the merchant read a banner about
            // her data. The shop's own currency, or the pound, never an empty value.
            currency: product?.currency ?? (isValidCurrency(storeCurrency ?? "") ? String(storeCurrency).trim().toUpperCase() : DEFAULT_CURRENCY),
            description,
            images,
            lowStockAt: numbers.lowStockAt ?? null,
            stock: hasOptions || !tracked ? null : numbers.stock ?? null,
          },
        }),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; product?: SavedProduct; message?: string; stock_ignored?: boolean; nameClipped?: boolean; imageNote?: string };
      if (!reply.ok || !body.ok || !body.product) {
        setError(body.message ?? "الحفظ فشل.");
        return;
      }
      // The count the route dropped because the product is sold in options. The form hides the field when
      // it knows, so this is the case where it did not know — and the merchant hears it instead of
      // reading a success over a number that was never written.
      // الاسم اتقص في السيرفر: الخانة بترجع لللي اتحفظ فعلًا، والتاجر بيقرا إنه قص.
      // الصورة اتحفظت والنسخة المصغّرة لأ: المنتج محفوظ، والتاجر بيقرا اللي ناقص بدل ما يفتكره اتحفظ.
      if (body.imageNote) setUploadNote(body.imageNote);
      if (body.nameClipped) {
        const clipped = clipName(name).value;
        setName(clipped);
        setError(`الاسم كان أطول من 120 حرف — اتحفظ ${[...clipped].length} حرف: «${clipped}».`);
      }
      onSaved(body.stock_ignored ? { ...body.product, stockIgnored: true } : body.product, !product);
    } catch (failure) {
      setError(humanWriteError(failure, "الحفظ فشل — جرّب تاني."));
    } finally {
      setBusy(false);
    }
  };

  // السعر من نفس الحقل الموحّد: الغموض بيتسأل، والرفض بيتقال، واللي هيتحفظ بيتعرض.
  const priceState = moneyState(price);
  const nameState = nameLengthState(name);
  // رقم غامض في أي حقل مبلغ بيقفل الحفظ — السبب مكتوب، مش زرار ساكت.
  const ambiguousField = firstAmbiguousField([
    ["السعر", price],
    ["قبل الخصم", salePrice],
    ["تنبيه المخزون", lowStockAt],
    ...(hasOptions || !tracked ? [] : ([["الكمية", stock]] as Array<[string, string]>)),
  ]);

  return (
    <Modal
      open={open}
      title={product ? `تعديل «${product.name}»` : "منتج جديد"}
      onClose={onClose}
      footer={
        <>
          <Button kind="tertiary" size="sm" onClick={onClose}>إلغاء</Button>
          <Button size="sm" loading={busy} onClick={() => void save()} disabled={!name.trim() || uploading || Boolean(ambiguousField)}>
            {product ? "احفظي التعديل" : "أضيفي المنتج"}
          </Button>
          {/* زرار مقفول لازم يقول ليه على الشاشة، مش في `title` بس: على الموبايل مفيش hover. */}
          {!name.trim() || uploading || ambiguousField ? (
            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", alignSelf: "center" }} data-why>
              {uploading
                ? "بنرفع الصورة الأول…"
                : ambiguousField
                  ? `«${ambiguousField}» فيه رقم غامض — اختار الرقم الصح من الزرارين تحته عشان الزرار يفتح.`
                  : "اكتبي اسم المنتج الأول عشان الزرار يفتح."}
            </span>
          ) : null}
        </>
      }
    >
      <div style={{ display: "grid", gap: "var(--space-3)" }}>
        {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}

        <Field
          label="اسم المنتج"
          required
          help="الاسم اللي العميلة بتقراه في المتجر وفي صفحة المنتج."
          error={nameState.message}
        >
          <Input label="اسم المنتج" value={name} onChange={setName} placeholder="سيرم فيتامين سي 30 مل" />
          {/* العدّاد ظاهر من أول حرف: التاجر يعرف إن فيه حد قبل ما يوصله، والقص بيقول إنه قص. */}
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4, fontSize: "var(--text-xs)", color: nameState.over ? "var(--danger-graphic)" : "var(--text-muted)" }} data-name-counter>
            <span>{nameState.counter}</span>
            {nameState.over ? <span>{nameState.message}</span> : null}
          </div>
        </Field>

        <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "1fr 1fr" }}>
          <Field label="السعر" help="سيبه فاضي لو لسه مش محدّد — المنتج بلا سعر مابيستقبلش أوردر." error={fieldError.price ?? priceState.issue ?? null}>
            <Input label="السعر" value={price} onChange={setPrice} inputMode="numeric" placeholder="مثال: 699" />
            {/* رقم غامض (`1.200`) بيتسأل عنه بخيارين: 1.2 ولا 1200. التخمين الغلط بيبيع بـ1.2 بدل 1200. */}
            {priceState.ambiguous ? (
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>تقصد أنهي رقم؟</span>
                {[priceState.ambiguous.low, priceState.ambiguous.high].map((option) => (
                  <Button key={option} kind="secondary" size="sm" onClick={() => setPrice(String(option))}>
                    {option.toLocaleString("ar-EG-u-nu-latn")}
                  </Button>
                ))}
              </div>
            ) : null}
          </Field>
          <Field label="قبل الخصم" help="لو فيه خصم، ده السعر اللي بيتشطب. فاضي = مفيش خصم." error={fieldError.salePrice ?? null}>
            <Input label="قبل الخصم" value={salePrice} onChange={setSalePrice} inputMode="numeric" placeholder="مثال: 899" />
          </Field>
        </div>

        <Field label="الصورة" help="صورة واحدة تكفي. الأبعاد المربعة أحسن على الموبايل.">
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: "var(--radius-field)", border: "1px solid var(--border-hair)", display: "block" }} />
            ) : (
              <span aria-hidden="true" style={{ width: 56, height: 56, borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", border: "1px solid var(--border-hair)" }} />
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
                event.target.value = "";
              }}
              style={{ display: "none" }}
            />
            <Button kind="secondary" size="sm" loading={uploading} onClick={() => fileInput.current?.click()}>
              {imageUrl ? "غيّري الصورة" : "ارفعي صورة"}
            </Button>
            {imageUrl ? (
              <Button
                kind="tertiary"
                size="sm"
                onClick={() => {
                  setImageUrl("");
                  setImage800Url(null);
                  setImage390Url(null);
                }}
              >
                شيلها
              </Button>
            ) : null}
            {uploadNote ? <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{uploadNote}</span> : null}
          </div>
        </Field>

        <Field label="الوصف" help="الكلام اللي بيتقرا تحت اسم المنتج: المقاس، المكوّنات، طريقة الاستخدام.">
          <Textarea label="الوصف" value={description} onChange={setDescription} rows={5} placeholder="سيرم خفيف بفيتامين سي 15٪ — للبشرة الدهنية، بيتحط مرة في اليوم." />
        </Field>

        <Field label="صور إضافية" help="لحد 5 صور. الأولى في الرف بتفضل هي الصورة الأساسية فوق.">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {images.map((image, index) => (
              <span key={`${image.url}-${index}`} style={{ position: "relative", display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: "var(--radius-field)", border: "1px solid var(--border-hair)", display: "block" }} />
                {/* الترتيب جزء من الصورة: اللي فوق هنا هو اللي الزائر بيشوفه الأول بعد الصورة الأساسية. */}
                {/* سبب قفل السهمين مكتوب مرة واحدة فوق المعرض: الأول مالهاش فوقها، والآخر مالهاش تحتها. */}
                <span id="image-order-hint" style={{ display: "block", fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>أول صورة ثابتة في المقدمة، وآخر صورة ثابتة في الآخر.</span>
                <span style={{ display: "flex", gap: 4 }}>
                  <button
                    type="button"
                    aria-label={`حرّك الصورة ${index + 1} لقدام`}
                    disabled={index === 0}
                    // السبب ظاهر للمستخدم مش في `title`: أول صورة مالهاش مكان فوقها.
                    aria-describedby="image-order-hint"
                    onClick={() => setImages((prev) => moveImage(prev, index, -1))}
                    style={{ width: 22, height: 22, borderRadius: 6, border: "1px solid var(--border-hair)", background: "var(--surface-card)", cursor: index === 0 ? "not-allowed" : "pointer", opacity: index === 0 ? 0.45 : 1, fontSize: 12, lineHeight: 1, color: "var(--text-secondary)" }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`حرّك الصورة ${index + 1} لورا`}
                    disabled={index === images.length - 1}
                    aria-describedby="image-order-hint"
                    onClick={() => setImages((prev) => moveImage(prev, index, 1))}
                    style={{ width: 22, height: 22, borderRadius: 6, border: "1px solid var(--border-hair)", background: "var(--surface-card)", cursor: index === images.length - 1 ? "not-allowed" : "pointer", opacity: index === images.length - 1 ? 0.45 : 1, fontSize: 12, lineHeight: 1, color: "var(--text-secondary)" }}
                  >
                    ↓
                  </button>
                </span>
                <button
                  type="button"
                  aria-label="شيل الصورة"
                  onClick={() => setImages((prev) => prev.filter((_, at) => at !== index))}
                  style={{ position: "absolute", top: -6, insetInlineEnd: -6, width: 20, height: 20, borderRadius: 999, border: 0, background: "var(--surface-card)", boxShadow: "var(--shadow-card)", cursor: "pointer", fontSize: 12, lineHeight: 1, color: "var(--text-secondary)" }}
                >
                  ×
                </button>
              </span>
            ))}
            <input
              ref={galleryInput}
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadGallery(file);
                event.target.value = "";
              }}
              style={{ display: "none" }}
            />
            <Button kind="secondary" size="sm" loading={uploadingGallery} disabled={images.length >= 5} onClick={() => galleryInput.current?.click()}>
              ضيفي صورة
            </Button>
            {uploadNote ? <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{uploadNote}</span> : null}
          </div>
        </Field>

        <Field
          label="وصف الصورة الأساسية"
          help="قارئ الشاشة بيقرا الوصف ده. سايبه فاضي = بيستخدم اسم المنتج — والاسم بيتكتب وقت العرض مش في القاعدة."
        >
          <Input label="وصف الصورة الأساسية" value={imageAlt} onChange={(next) => setImageAlt(next.slice(0, 160))} placeholder="كيس مخدة قطن أبيض على سرير" />
        </Field>

        {images.length ? (
          <Field label="وصف صور المعرض" help="لكل صورة وصفها. الصورة الزخرفية تتعلّم «زخرفية» — ساعتها بتترسم بلا وصف عن قصد، مش بالسهو.">
            <div style={{ display: "grid", gap: 8 }}>
              {images.map((image, index) => (
                <div key={`${image.url}-${index}`} style={{ display: "grid", gap: 6 }}>
                  <Input
                    label={`وصف الصورة ${index + 1}`}
                    value={image.alt}
                    onChange={(next) =>
                      setImages((prev) => prev.map((item, at) => (at === index ? { ...item, alt: next.slice(0, 160) } : item)))
                    }
                    placeholder="زجاجة زيت جوز الهند على رخام"
                  />
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                    <input
                      type="checkbox"
                      checked={image.decorative}
                      onChange={(event) =>
                        setImages((prev) => prev.map((item, at) => (at === index ? { ...item, decorative: event.target.checked } : item)))
                      }
                    />
                    صورة زخرفية — قارئ الشاشة بيتخطاها
                  </label>
                </div>
              ))}
            </div>
          </Field>
        ) : null}

        <Field label="المجموعة" help="اسم مجموعة بسيط: «عروض»، «العناية بالبشرة». سيبيه فاضي لو مش في مجموعة.">
          <Input label="المجموعة" value={collection} onChange={setCollection} placeholder="عروض" />
          {/* الكود اللي التاجر بيعرف بيه المنتج في مخزنه — بيستورده في CSV، فلازم يشوفه ويعدّله هنا. */}
          <Input label="كود المنتج (SKU)" value={sku} onChange={setSku} placeholder="QA-IG-1" />
          {collections.length ? (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              {collections.map((item) => (
                <Button key={item} kind={collection === item ? "primary" : "secondary"} size="sm" onClick={() => setCollection(item)}>
                  {item}
                </Button>
              ))}
            </div>
          ) : null}
        </Field>

        {/* The quantity the shop has counted. Without it a product is «غير متتبَّع» and the inventory
            screen can only say «حدد كمية من صفحة المنتج» — which had no field to point at. */}
                <Field
          label="الوسوم"
          help={
            product
              ? "وسم = تصنيف بتاعك إنت: «صيف»، «هدايا». مابيظهرش للعميل، وبيتفلتر بيه في شاشة المنتجات. لحد 12 وسم للمنتج."
              : "الوسوم بتتضاف بعد ما المنتج يتسجل — احفظي المنتج الأول، وبعدها الوسوم بتظهر هنا."
          }
        >
          {product ? (
            <div>
              <ProductTags
                productId={product.id}
                tags={tags}
                canEdit={!roleLoading && canEdit}
                onSaved={(next, message) => {
                  setTagNote(message);
                  if (next) setTags(next);
                }}
              />
              <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                الوسم بيتحفظ لوحده أول ما تضيفيه — مش مستني زرار الحفظ تحت.
              </span>
              {tagNote ? <p style={{ margin: "6px 0 0", fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>{tagNote}</p> : null}
            </div>
          ) : (
            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش وسوم لسه — المنتج لسه مش متسجل.</span>
          )}
        </Field>

<Field label="الكمية" error={fieldError.stock ?? null} help={hasOptions ? "المنتج ده بيتحرك من خياراته — عدّلي كمية كل خيار من جدول الخيارات تحت. رقم المنتج هنا مجموع للعرض بس." : "اللي عدّيته في المخزن. سيبها فاضية لو المنتج مش متتبَّع — مش صفر."}>
          {hasOptions ? (
            <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
              الكمية بتتظبط من الخيارات — مش من هنا.
            </p>
          ) : (
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Input label="الكمية" value={stock} onChange={setStock} inputMode="numeric" placeholder="مثال: 24" />
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
              <input
                type="checkbox"
                checked={tracked}
                onChange={(event) => {
                  setTracked(event.target.checked);
                  if (!event.target.checked) setStock("");
                }}
              />
              متتبَّع — يوقف البيع لما الكمية تخلص
            </label>
          </div>
          )}
        </Field>
        <Field label="تنبيه المخزون" error={fieldError.lowStockAt ?? null} help="لما الكمية توصل للرقم ده، المنتج بيتعلّم «قرّب يخلص» في شاشة المخزون. سيبيه فاضي لو مش عايز تنبيه.">
          <Input label="تنبيه المخزون" value={lowStockAt} onChange={setLowStockAt} inputMode="numeric" placeholder="مثال: 5" />
        </Field>

        <Field label="ظاهر في المتجر؟" help="«موقوف» بيخفيه من المتجر ومن القوايم، وبيخلي صفحته تقول إنه مش متاح.">
          <Select label="ظاهر في المتجر؟" value={active} onChange={setActive} options={[{ value: "1", label: "ظاهر" }, { value: "0", label: "موقوف" }]} />
        </Field>
      </div>
    </Modal>
  );
}
