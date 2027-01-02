"use client";
// المراجعات: اللي العملاء كتبوه فعلًا على المنتجات، من جدول `store_reviews`.
//
// الشاشة مش بتحسب ولا بتخترع نجمة: بتقرا التقييم اللي اتسجل بعد أوردر حقيقي، وبتسمح للتاجر يخفيه من
// صفحة المنتج من غير ما يمسح كلام العميل. مفيش تقييم واحد = الشاشة تقول كده.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { Badge, Card, EmptyState, PageHeader, Skeleton } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { toArabicDigits } from "@/lib/text/digits";
import { useWrite } from "@/lib/auth/write";

type Row = {
  id: string;
  product_id: string;
  rating: number;
  body: string | null;
  customer_name: string;
  status: "published" | "hidden" | "pending";
  created_at: string;
  store_products: { name: string } | { name: string }[] | null;
};

function productName(row: Row): string {
  const joined = row.store_products;
  if (!joined) return "منتج محذوف";
  const one = Array.isArray(joined) ? joined[0] : joined;
  return one?.name ?? "منتج محذوف";
}

export default function ReviewsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  // الكتابة محتاجة صلاحية تعديل — المشاهد بيقرا بس، والسبب مكتوب جنب الزرار.
  const write = useWrite();
  const readOnly = write.readOnly;
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [filter, setFilter] = useState<"all" | "pending" | "published" | "hidden">("all");

  const load = useCallback(async () => {
    const read = await supabase()
      .from("store_reviews")
      .select("id,product_id,rating,body,customer_name,status,created_at,store_products(name)")
      .order("created_at", { ascending: false })
      .limit(200);
    if (read.error) {
      setError(humanError(read.error));
      setState("error");
      return;
    }
    setRows((read.data ?? []) as unknown as Row[]);
    setState("ready");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = useMemo(() => {
    const published = rows.filter((row) => row.status === "published");
    const sum = published.reduce((total, row) => total + row.rating, 0);
    // كل عدّاد بيعدّ حالته هو. «مخفية» كانت `rows - published` — يعني المستني كان بيتحسب مخفي،
    // فمراجعة واحدة مستنية وصفر مخفية كانت الشاشة تقول «1 مخفية» والتاب يبقى فاضي.
    return {
      total: rows.length,
      published: published.length,
      hidden: rows.filter((row) => row.status === "hidden").length,
      pending: rows.filter((row) => row.status === "pending").length,
      average: published.length ? sum / published.length : null,
    };
  }, [rows]);

  // A review is stored `pending` and stays off the storefront until someone publishes it. The list
  // says so on every row, because a review that never appears with no explanation reads as a bug.
  const shown = filter === "all" ? rows : rows.filter((row) => row.status === filter);
  const pending = rows.filter((row) => row.status === "pending").length;

  const toggle = async (row: Row) => {
    setBusy(row.id);
    setNote(null);
    const next = row.status === "published" ? "hidden" : "published";
    // Read back: a refused update answers with no rows and no error, and a review the merchant believes she
    // hid stays on the storefront.
    const write = await supabase().from("store_reviews").update({ status: next }).eq("id", row.id).select("id");
    setBusy(null);
    if (write.error) {
      setNote({ tone: "error", text: humanWriteError(write.error) });
      return;
    }
    if (!((write.data ?? []) as unknown[]).length) {
      setNote({ tone: "error", text: "المراجعة ماتغيّرتش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعدّل المراجعة دي، يا إما اتحذفت قبل كده." });
      return;
    }
    setNote({
      tone: "success",
      text:
        next === "hidden"
          ? "المراجعة اتخفت من صفحة المنتج، والكلام لسه محفوظ."
          : "المراجعة بقت ظاهرة على صفحة المنتج.",
    });
    void load();
  };

  return (
    <Shell title="المراجعات">
      <PageHeader
        eyebrow="المنتجات"
        title="المراجعات"
        description="تقييمات العملاء على المنتجات، من أوردرات حقيقية. تخفي المراجعة يشيلها من صفحة المنتج، ومش بيمسح كلام العميل."
      />
      {state === "loading" ? <Skeleton height={220} /> : null}
      {state === "error" ? <Card><EmptyState art="generic" title="مقدرناش نقرا المراجعات" description={error ?? undefined} /></Card> : null}
      {state === "ready" ? (
        summary.total === 0 ? (
          <Card>
            <EmptyState
              art="generic"
              title="مفيش مراجعات لسه"
              description="المتجر مفيهوش تقييم واحد لحد الآن. أول ما عميل يقيّم منتج بعد أوردر، هتلاقي هنا اسمه وعدد النجوم وكلامه."
              action={
                <Link href="/products/" prefetch={false} style={{ display: "inline-flex", alignItems: "center", minHeight: 40, padding: "0 18px", borderRadius: 10, border: "1px solid var(--border-default)", color: "var(--text-primary)", textDecoration: "none", fontSize: 13, fontWeight: 600 }}>
                  افتحي المنتجات
                </Link>
              }
            />
          </Card>
        ) : (
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            {note ? <p style={{ margin: 0, fontSize: "var(--text-13)", color: note.tone === "error" ? "var(--danger-text, #b42318)" : "var(--text-secondary)" }}>{note.text}</p> : null}
            <Card title={`${toArabicDigits(String(summary.total))} مراجعة`} description={summary.average === null ? "مفيش مراجعة منشورة بعد." : `المتوسط ${toArabicDigits(summary.average.toFixed(1))} من 5 · ${toArabicDigits(String(summary.published))} منشورة · ${toArabicDigits(String(summary.pending))} مستنية نشر · ${toArabicDigits(String(summary.hidden))} مخفية`}>
              <div style={{ display: "grid", gap: "var(--space-2)" }}>
                <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
                  التقييم بيتسجل «مستني نشر» ومش بيظهر في المتجر لحد ما تنشره. العدد المستني: {toArabicDigits(String(pending))}.
                </p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {([["all", "الكل"], ["pending", "مستنية نشر"], ["published", "منشورة"], ["hidden", "مخفية"]] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      aria-pressed={filter === key}
                      style={{
                        minHeight: 32,
                        padding: "0 12px",
                        borderRadius: 8,
                        border: `1px solid ${filter === key ? "var(--accent-line)" : "var(--border-default)"}`,
                        background: filter === key ? "var(--surface-sunken)" : "var(--surface-card)",
                        color: filter === key ? "var(--text-primary)" : "var(--text-secondary)",
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {shown.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش تقييم في الحالة دي.</p>
                ) : null}
                {shown.map((row) => (
                  <div key={row.id} style={{ display: "grid", gap: 6, padding: "12px 0", borderTop: "1px solid var(--border-hair)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{productName(row)}</strong>
                      <Badge tone={row.status === "published" ? "success" : row.status === "pending" ? "warning" : "neutral"}>
                        {row.status === "published" ? "منشورة" : row.status === "pending" ? "مستنية نشر" : "مخفية"}
                      </Badge>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{toArabicDigits(String(row.rating))} من 5 · {row.customer_name} · {new Date(row.created_at).toLocaleDateString("ar-EG-u-nu-latn")}</span>
                      <button
                        type="button"
                        data-why={readOnly ? write.why : undefined} title={readOnly ? write.why : undefined}
                        disabled={readOnly || busy === row.id}
                        onClick={() => void toggle(row)}
                        style={{ marginInlineStart: "auto", minHeight: 32, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-secondary)", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
                      >
                        {row.status === "published" ? "اخفيها" : row.status === "pending" ? "انشر التقييم" : "انشرها"}
                      </button>
                    </div>
                    {row.body ? <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.8, color: "var(--text-secondary)" }}>{row.body}</p> : null}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )
      ) : null}
    </Shell>
  );
}
