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

type Row = {
  id: string;
  product_id: string;
  rating: number;
  body: string | null;
  customer_name: string;
  status: "published" | "hidden";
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
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);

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
    return {
      total: rows.length,
      published: published.length,
      hidden: rows.length - published.length,
      average: published.length ? sum / published.length : null,
    };
  }, [rows]);

  const toggle = async (row: Row) => {
    setBusy(row.id);
    setNote(null);
    const next = row.status === "published" ? "hidden" : "published";
    const write = await supabase().from("store_reviews").update({ status: next }).eq("id", row.id);
    setBusy(null);
    if (write.error) {
      setNote({ tone: "error", text: humanWriteError(write.error) });
      return;
    }
    setNote({ tone: "success", text: next === "hidden" ? "المراجعة اتخفت من صفحة المنتج، والكلام لسه محفوظ." : "المراجعة رجعت تظهر على صفحة المنتج." });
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
            <Card title={`${toArabicDigits(String(summary.total))} مراجعة`} description={summary.average === null ? "مفيش مراجعة منشورة بعد." : `المتوسط ${toArabicDigits(summary.average.toFixed(1))} من 5 · ${toArabicDigits(String(summary.published))} منشورة · ${toArabicDigits(String(summary.hidden))} مخفية`}>
              <div style={{ display: "grid", gap: "var(--space-2)" }}>
                {rows.map((row) => (
                  <div key={row.id} style={{ display: "grid", gap: 6, padding: "12px 0", borderTop: "1px solid var(--border-hair)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{productName(row)}</strong>
                      <Badge tone={row.status === "published" ? "success" : "neutral"}>{row.status === "published" ? "منشورة" : "مخفية"}</Badge>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{toArabicDigits(String(row.rating))} من 5 · {row.customer_name} · {new Date(row.created_at).toLocaleDateString("ar-EG-u-nu-latn")}</span>
                      <button
                        type="button"
                        disabled={busy === row.id}
                        onClick={() => void toggle(row)}
                        style={{ marginInlineStart: "auto", minHeight: 32, padding: "0 12px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-secondary)", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
                      >
                        {row.status === "published" ? "اخفيها" : "رجّعيها"}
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
