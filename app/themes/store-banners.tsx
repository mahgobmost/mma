"use client";
// The banners at the top of the shop, written by the merchant.
//
// The shop page has had a slider since the template learned to run one, and there was no way to fill it:
// the banners live in the page's body (`options.banners`) and nothing on any screen wrote that key. A
// feature a merchant cannot reach is a feature that does not exist.
//
// The form edits what the shop renders and nothing more: a picture, a title, a line, and one button with
// its words and its destination. An empty row is what a form looks like while it is being filled in, so
// it is dropped on save rather than stored as an empty banner.
import { Button, Input } from "../../components/ui/kit";
import { MAX_BANNERS, type Banner } from "../../lib/store/banners";

export type BannerDraft = { image?: string; title?: string; line?: string; cta?: string; href?: string };

type Props = {
  value: BannerDraft[];
  onChange: (next: BannerDraft[]) => void;
  saving: boolean;
  onSave: () => void;
  /** المشاهد بيقرا البانرات ومايكتبهاش: الأزرار بتتقفل وبتقول ليه. */
  readOnly?: boolean;
  why?: string;
  /** Where the shop lives, so the merchant can look at what she just wrote. */
  previewHref?: string;
};

const blank: BannerDraft = { image: "", title: "", line: "", cta: "", href: "" };

export function StoreBanners({ value, onChange, saving, onSave, previewHref, readOnly = false, why }: Props) {
  const rows = value.length ? value : [];
  const set = (index: number, key: keyof BannerDraft, next: string) => {
    onChange(rows.map((row, position) => (position === index ? { ...row, [key]: next } : row)));
  };
  const move = (index: number, by: number) => {
    const target = index + by;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const [row] = next.splice(index, 1);
    if (row) next.splice(target, 0, row);
    onChange(next);
  };
  const filled = rows.filter((row) => (row.image ?? "").trim()).length;

  return (
    <section
      id="store-banners"
      style={{ background: "var(--surface-card)", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 12, padding: 16, display: "grid", gap: 12, minWidth: 0 }}
    >
      <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
        <strong style={{ fontSize: 15 }}>بانرات المتجر</strong>
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
          {filled
            ? `${filled} بانر بيظهر في أول المتجر، وبيتغيّر كل 7 ثواني.`
            : "من غير بانرات، المتجر بيفتح على صورة منتج واحد زي دلوقتي."}
        </span>
        {previewHref ? (
          <a href={previewHref} target="_blank" rel="noreferrer" style={{ marginInlineStart: "auto", fontSize: 12.5, fontWeight: 700, color: "var(--accent-text)" }}>
            شوفي المتجر
          </a>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>
          ضيفي بانر بصورة وعنوان — يبان أول حاجة الزائر يشوفها.
        </p>
      ) : null}

      {rows.map((row, index) => (
        <div key={index} style={{ border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: 12, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <strong style={{ fontSize: 13.5 }}>بانر {index + 1}</strong>
            <div style={{ marginInlineStart: "auto", display: "flex", gap: 6 }}>
              <Button kind="tertiary" size="sm" why={index === 0 ? "ده أول بانر — مفيش اللي قبله." : undefined} disabled={index === 0} onClick={() => move(index, -1)}>
                لفوق
              </Button>
              <Button kind="tertiary" size="sm" why={index === rows.length - 1 ? "ده آخر بانر — مفيش اللي بعده." : undefined} disabled={index === rows.length - 1} onClick={() => move(index, 1)}>
                لتحت
              </Button>
              <Button kind="tertiary" size="sm" why={readOnly ? why : undefined} disabled={readOnly} onClick={() => onChange(rows.filter((_, position) => position !== index))}>
                حذف
              </Button>
            </div>
          </div>
          <Input disabled={readOnly} label="رابط الصورة" help="لينك صورة من المتجر أو من أي مكان عام." value={row.image ?? ""} onChange={(next) => set(index, "image", next)} placeholder="https://…" />
          <Input disabled={readOnly} help={readOnly ? why : undefined} label="العنوان" value={row.title ?? ""} onChange={(next) => set(index, "title", next)} placeholder="عرض الشهر" />
          <Input disabled={readOnly} label="سطر تحت العنوان" help="اختياري — جملة واحدة." value={row.line ?? ""} onChange={(next) => set(index, "line", next)} placeholder="خصم 20% لحد آخر الأسبوع" />
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}>
            <Input disabled={readOnly} label="كلام الزرار" help="اختياري — لازم معاه وجهة." value={row.cta ?? ""} onChange={(next) => set(index, "cta", next)} placeholder="اطلب دلوقتي" />
            <Input disabled={readOnly} help={readOnly ? why : undefined} label="الزرار يودّي فين" value={row.href ?? ""} onChange={(next: string) => set(index, "href", next)} placeholder="/s/اسم-المتجر/cart" />
          </div>
        </div>
      ))}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Button kind="secondary" size="sm" why={readOnly ? why : rows.length >= MAX_BANNERS ? `الحد ${MAX_BANNERS} بانرات — شيل واحد عشان تضيفي.` : undefined} disabled={readOnly || rows.length >= MAX_BANNERS} onClick={() => onChange([...rows, { ...blank }])}>
          ضيفي بانر
        </Button>
        <Button kind="primary" size="sm" why={readOnly ? why : undefined} disabled={readOnly} loading={saving} onClick={onSave}>
          احفظي البانرات
        </Button>
        <span style={{ fontSize: 12, color: "var(--text-muted)", alignSelf: "center" }}>{`أقصى عدد ${MAX_BANNERS} بانرات.`}</span>
      </div>
    </section>
  );
}

/** What the screen holds while the merchant types: the saved banners, in the form's own shape. */
export function draftsFrom(saved: Banner[]): BannerDraft[] {
  return saved.map((banner) => ({ image: banner.image, title: banner.title, line: banner.line ?? "", cta: banner.cta ?? "", href: banner.href ?? "" }));
}
