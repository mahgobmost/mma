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
import { Banner, Button, Field, Input, Modal, Select } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";

export type FormProduct = {
  id: string;
  name: string;
  price: number | null;
  salePrice: number | null;
  currency: string | null;
  imageUrl: string | null;
  active: boolean;
  collection: string | null;
};

export type SavedProduct = {
  id: string;
  name: string;
  price: number | null;
  salePrice: number | null;
  displayedPrice: number | null;
  currency: string | null;
  imageUrl: string | null;
  collection: string | null;
  active: boolean;
  productUrl: string | null;
};

const amount = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

export default function ProductForm({
  open,
  product,
  collections,
  onClose,
  onSaved,
}: {
  open: boolean;
  product: FormProduct | null;
  collections: string[];
  onClose: () => void;
  onSaved: (saved: SavedProduct, created: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [collection, setCollection] = useState("");
  const [active, setActive] = useState("1");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  // A fresh form each time it opens: the last product's price must never appear under a new name.
  useEffect(() => {
    if (!open) return;
    setName(product?.name ?? "");
    setPrice(amount(product?.price));
    setSalePrice(amount(product?.salePrice));
    setImageUrl(product?.imageUrl ?? "");
    setCollection(product?.collection ?? "");
    setActive(product && !product.active ? "0" : "1");
    setError(null);
  }, [open, product]);

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const form = new FormData();
      form.append("file", file);
      form.append("kind", "image");
      const reply = await fetch("/api/landing/media", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: form });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; url?: string; message?: string };
      if (!reply.ok || !body.ok || !body.url) {
        setError(body.message ?? "الصورة مااترفعتش.");
        return;
      }
      setImageUrl(body.url);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "الصورة مااترفعتش.");
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/products/save", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: product ? "update" : "create",
          id: product?.id,
          product: { name, price, salePrice, imageUrl, collection, active: active === "1", currency: product?.currency ?? null },
        }),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; product?: SavedProduct; message?: string };
      if (!reply.ok || !body.ok || !body.product) {
        setError(body.message ?? "الحفظ فشل.");
        return;
      }
      onSaved(body.product, !product);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "الحفظ فشل.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={product ? `تعديل «${product.name}»` : "منتج جديد"}
      onClose={onClose}
      footer={
        <>
          <Button kind="tertiary" size="sm" onClick={onClose}>إلغاء</Button>
          <Button size="sm" loading={busy} onClick={() => void save()} disabled={!name.trim() || uploading}>
            {product ? "احفظي التعديل" : "أضيفي المنتج"}
          </Button>
        </>
      }
    >
      <div style={{ display: "grid", gap: "var(--space-3)" }}>
        {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}

        <Field label="اسم المنتج" required help="الاسم اللي العميلة بتقراه في المتجر وفي صفحة المنتج.">
          <Input label="اسم المنتج" value={name} onChange={setName} placeholder="سيرم فيتامين سي ٣٠ مل" />
        </Field>

        <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "1fr 1fr" }}>
          <Field label="السعر" help="سيبه فاضي لو لسه مش محدّد — المنتج بلا سعر مابيستقبلش أوردر.">
            <Input label="السعر" value={price} onChange={setPrice} inputMode="numeric" placeholder="699" />
          </Field>
          <Field label="قبل الخصم" help="لو فيه خصم، ده السعر اللي بيتشطب. فاضي = مفيش خصم.">
            <Input label="قبل الخصم" value={salePrice} onChange={setSalePrice} inputMode="numeric" placeholder="899" />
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
            {imageUrl ? <Button kind="tertiary" size="sm" onClick={() => setImageUrl("")}>شيلها</Button> : null}
          </div>
        </Field>

        <Field label="المجموعة" help="اسم مجموعة بسيط: «عروض»، «العناية بالبشرة». سيبيه فاضي لو مش في مجموعة.">
          <Input label="المجموعة" value={collection} onChange={setCollection} placeholder="عروض" />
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

        <Field label="ظاهر في المتجر؟" help="«موقوف» بيخفيه من المتجر ومن القوايم، وبيخلي صفحته تقول إنه مش متاح.">
          <Select label="ظاهر في المتجر؟" value={active} onChange={setActive} options={[{ value: "1", label: "ظاهر" }, { value: "0", label: "موقوف" }]} />
        </Field>
      </div>
    </Modal>
  );
}
