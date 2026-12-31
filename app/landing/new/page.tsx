"use client";
// «لاندنج جديدة»: بيانات المنتج وصوره في شاشة واحدة، وبعدها المحرر.
//
// This is the entry the merchant asked for: no brand brain to fill first, no campaign to build, no
// model call to wait for. The four things she knows — the name, the price, the photos and what the
// offer says — are enough to write a page, and everything after that is the editor she already has.
//
// The photos are resized in the browser before they are uploaded (see components/studio/ImageDrop),
// so the weight line under the drop zone is the weight the customer will actually download.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";
import { Banner, Button, Card, Field, Input, PageHeader, Textarea } from "@/components/ui/kit";
import ImageDrop from "@/components/studio/ImageDrop";
import { humanBytes } from "@/lib/landing/media";
import type { UploadedImage } from "@/lib/landing/optimize";

type Draft = {
  name: string;
  price: string;
  wasPrice: string;
  storeUrl: string;
  headline: string;
  subhead: string;
  benefits: string;
  faqs: string;
  specs: string;
  returnDays: string;
};

const EMPTY: Draft = { name: "", price: "", wasPrice: "", storeUrl: "", headline: "", subhead: "", benefits: "", faqs: "", specs: "", returnDays: "14" };

/** A number the merchant typed, whether she typed it in Latin digits or Arabic ones. */
function numberFrom(text: string): number {
  const latin = text.replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
  const value = Number(latin.replace(/[^\d.]/g, ""));
  return Number.isFinite(value) ? value : 0;
}

const lines = (text: string): string[] => text.split("\n").map((line) => line.trim()).filter(Boolean);

/**
 * The brief generator's page for what the merchant typed, or null when it cannot answer: no key, no
 * allowance, or a model that did not return JSON. The page is built either way, one press later.
 */
async function briefOptions(token: string, draft: Draft, cod: boolean, freeShipping: boolean): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch("/api/landing/generate", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({
        mode: "from-brief",
        brief: {
          productName: draft.name.trim(),
          price: numberFrom(draft.price),
          wasPrice: numberFrom(draft.wasPrice) || undefined,
          offer: {
            shipping: freeShipping ? "مجاني" : "",
            cod,
            returns: numberFrom(draft.returnDays) ? `استبدال خلال ${numberFrom(draft.returnDays)} يوم` : "",
          },
        },
      }),
    });
    const out = (await res.json()) as { ok?: boolean; page?: Record<string, unknown> };
    return out.page && typeof out.page === "object" ? out.page : null;
  } catch {
    return null;
  }
}

export default function NewLandingPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [cod, setCod] = useState(true);
  const [freeShipping, setFreeShipping] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<"name" | "price", string>>>({});
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof Draft, value: string) => setDraft((was) => ({ ...was, [key]: value }));
  const heaviest = images.reduce((most, image) => Math.max(most, image.bytes), 0);

  async function create() {
    const next: Partial<Record<"name" | "price", string>> = {};
    if (draft.name.trim().length < 2) next.name = "اكتب اسم المنتج";
    if (numberFrom(draft.price) <= 0) next.price = "اكتب سعر أكبر من صفر";
    setErrors(next);
    // A refusal that only paints a border is a refusal nobody hears: the name field sat below the fold, so
    // the merchant pressed the button, saw nothing, and pressed again. The screen says what is missing, takes
    // her to the field, and puts the cursor in it.
    const firstBad = next.name ? "name" : next.price ? "price" : null;
    if (firstBad) {
      setNote(next[firstBad] ?? null);
      const field = document.querySelector<HTMLElement>(`[data-field="${firstBad}"] input`);
      field?.scrollIntoView({ block: "center", behavior: "smooth" });
      field?.focus({ preventScroll: true });
      return;
    }

    setBusy(true);
    setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      // The page's shape comes from the brief generator, before the page exists: it picks the order and
      // the wording from the facts, and a page created without it would open in the editor as the
      // schema's defaults. A failed call costs the layout, never the page.
      const options = await briefOptions(token, draft, cod, freeShipping);
      const res = await fetch("/api/landing/source", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: draft.name.trim(),
          price: numberFrom(draft.price),
          wasPrice: numberFrom(draft.wasPrice) || undefined,
          storeUrl: draft.storeUrl.trim() || undefined,
          headline: draft.headline.trim() || undefined,
          subhead: draft.subhead.trim() || undefined,
          benefits: lines(draft.benefits).slice(0, 6),
          faqs: lines(draft.faqs).slice(0, 6).map((line) => {
            const [q, a] = line.split("|");
            return { q: (q ?? "").trim(), a: (a ?? "").trim() };
          }),
          specs: lines(draft.specs).map((line) => {
            const [label, value] = line.split("|");
            return { label: (label ?? "").trim(), value: (value ?? "").trim() };
          }),
          images: images.map((image) => image.url),
          imageVariants: Object.fromEntries(images.filter((image) => Object.keys(image.variants).length).map((image) => [image.url, image.variants])),
          cod,
          freeShipping,
          returnDays: numberFrom(draft.returnDays) || 14,
          options: options ?? undefined,
        }),
      });
      const out = (await res.json()) as { ok?: boolean; id?: string; code?: string; message?: string };
      if (!res.ok || !out.ok || !out.id) {
        setNote(humanError(out.message, out.code === "no_project" ? "اعمل مشروع الأول من شاشة المشاريع، وبعدها ابني اللاندنج." : "الصفحة ماتعملتش."));
        return;
      }
      router.push(`/pages/edit/?id=${out.id}`);
    } catch (error) {
      setNote(humanError(error instanceof Error ? error.message : String(error), "الصفحة ماتعملتش."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthGuard>
      <Shell title="لاندنج جديدة">
        <PageHeader
          eyebrow="الصفحات"
          title="لاندنج جديدة"
          description="بيانات المنتج وصوره، وبعدها الصفحة بتفتح في المحرر تعدّلها وتنشرها بلينك."
          actions={<Button onClick={() => void create()} loading={busy} disabled={busy}>اعمل الصفحة</Button>}
        />
        <div style={{ display: "grid", gap: "var(--space-4)", maxWidth: 760, minWidth: 0 }}>
          {/* No title: the same banner carries «اكتب اسم المنتج» (nothing was attempted yet) and a failed
              request (something was). A heading saying «الصفحة ماتعملتش» over a missing field is a lie. */}
          {note ? <Banner tone="error">{note}</Banner> : null}

          <Card title="الصور" description="أول صورة هي صورة الصفحة الرئيسية، والباقي جاليري. كل صورة بتتصغّر قبل الرفع.">
            <ImageDrop value={images} onChange={setImages} max={8} disabled={busy} />
            {images.length ? (
              <div style={{ marginTop: 8, fontSize: 12, color: "var(--text-secondary)" }}>
                {`${images.length} صورة · أتقل واحدة ${humanBytes(heaviest)}`}
              </div>
            ) : null}
          </Card>

          <Card title="بيانات المنتج" description="الاسم والسعر بس اللي لازمين. الباقي بيخلّي الصفحة أدق، وأي خانة تسيبها فاضية الصفحة بتشتغل من غيرها.">
            <div style={{ display: "grid", gap: "var(--space-4)" }}>
              <div data-field="name">
                <Input label="اسم المنتج" value={draft.name} onChange={(next) => set("name", next)} required error={errors.name ?? null} placeholder="ساعة T Ultra" />
              </div>
              <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
                <div data-field="price">
                  <Input label="السعر" value={draft.price} onChange={(next) => set("price", next)} inputMode="numeric" required error={errors.price ?? null} placeholder="مثال: 699" />
                </div>
                <Input label="السعر قبل الخصم" value={draft.wasPrice} onChange={(next) => set("wasPrice", next)} inputMode="numeric" help="اختياري — بيتعرض مشطوب" placeholder="مثال: 1300" />
              </div>
              <Input label="لينك المنتج في متجرك" value={draft.storeUrl} onChange={(next) => set("storeUrl", next)} placeholder="https://store.example.com/product" help="اختياري — بيظهر كزرار في الصفحة" />
              <Input label="العنوان" value={draft.headline} onChange={(next) => set("headline", next)} placeholder="لو سيبته فاضي، اسم المنتج هو العنوان" />
              <Input label="السطر اللي تحت العنوان" value={draft.subhead} onChange={(next) => set("subhead", next)} placeholder="اختياري" />
              <Textarea label="الفوايد" value={draft.benefits} onChange={(next) => set("benefits", next)} rows={3} help="سطر لكل فايدة، لحد 6" placeholder={"شكل شيك في الشغل\nبطارية 7 أيام\nمقاومة للماء"} />
              <Textarea label="أسئلة وأجوبة" value={draft.faqs} onChange={(next) => set("faqs", next)} rows={3} help="سؤال | جواب في كل سطر" placeholder="الشحن بياخد قد إيه؟ | 2 لـ4 أيام" />
              <Textarea label="مواصفات" value={draft.specs} onChange={(next) => set("specs", next)} rows={3} help="اسم | قيمة في كل سطر" placeholder="المقاس | 44 مم" />
              <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
                <Input label="مدة الاستبدال (أيام)" value={draft.returnDays} onChange={(next) => set("returnDays", next)} inputMode="numeric" />
                <Field label="الدفع" help="الصفحة بتجمع طلب دفع عند الاستلام">
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Button kind={cod ? "primary" : "secondary"} onClick={() => setCod(true)}>دفع عند الاستلام</Button>
                    <Button kind={cod ? "secondary" : "primary"} onClick={() => setCod(false)}>دفع أونلاين</Button>
                  </div>
                </Field>
                <Field label="الشحن" help="الشحن بيتحسب من جدول المحافظات في الإعدادات">
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Button kind={freeShipping ? "primary" : "secondary"} onClick={() => setFreeShipping(true)}>مجاني</Button>
                    <Button kind={freeShipping ? "secondary" : "primary"} onClick={() => setFreeShipping(false)}>بسعر المحافظة</Button>
                  </div>
                </Field>
              </div>
              <div>
                <Button onClick={() => void create()} loading={busy} disabled={busy} full>اعمل الصفحة وافتحها في المحرر</Button>
              </div>
            </div>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}
