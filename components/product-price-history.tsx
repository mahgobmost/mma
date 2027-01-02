"use client";
// سجل سعر المنتج: «كان بكام، وبقى كام، وامتى، ومين».
//
// التاجر اللي بيعدّل أسعار كتير بيسأل السؤال ده كل يوم: «أنا غيّرت السعر ده امتى؟». من غير سطر تاريخ
// بيرجع يقلب في الفواتير. والسطر بيقول الطريق كمان (فورم / استيراد) — عشان تغيير جه مع ملف 120 منتج
// مايتلبسش على تعديل بإيده.
import { useEffect, useState } from "react";
import { Card, Skeleton } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { describeChange } from "@/lib/products/price-log";
import { humanError } from "@/lib/ui/error-text";

type Row = {
  id: string;
  old_price: number | string | null;
  new_price: number | string | null;
  old_sale_price: number | string | null;
  new_sale_price: number | string | null;
  currency: string | null;
  source: string | null;
  changed_at: string;
};

const SOURCE: Record<string, string> = { form: "من الفورم", import: "من استيراد", bulk: "تعديل جماعي" };

function when(iso: string): string {
  const at = new Date(iso);
  if (!Number.isFinite(at.getTime())) return "";
  const day = new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short" }).format(at);
  const clock = new Intl.DateTimeFormat("ar-EG", { hour: "2-digit", minute: "2-digit" }).format(at);
  return `${day} · ${clock}`;
}

export default function ProductPriceHistory({ productId }: { productId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const read = await supabase()
          .from("product_price_changes")
          .select("id,old_price,new_price,old_sale_price,new_sale_price,currency,source,changed_at")
          .eq("product_id", productId)
          .order("changed_at", { ascending: false })
          .limit(20);
        if (!live) return;
        if (read.error) {
          // الجدول ممكن يكون لسه ماجاش على البيئة: السطر بيقول كده بدل ما الصفحة تسكت.
          setError(humanError(read.error, "سجل السعر مش متاح دلوقتي."));
          setRows([]);
          return;
        }
        setRows((read.data ?? []) as Row[]);
      } catch (failure) {
        if (!live) return;
        setError(humanError(failure, "سجل السعر مش متاح دلوقتي."));
        setRows([]);
      }
    })();
    return () => {
      live = false;
    };
  }, [productId]);

  return (
    <Card title="سجل السعر" description="كل تغيير سعر حقيقي على المنتج ده: القديم، الجديد، وامتى.">
      {rows === null ? (
        <div style={{ display: "grid", gap: 8 }}>
          <Skeleton height={14} width="50%" />
          <Skeleton height={14} width="70%" />
        </div>
      ) : error ? (
        <p role="alert" style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--danger-text, #b42318)" }}>{error}</p>
      ) : rows.length === 0 ? (
        <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
          مفيش تغيير سعر اتسجل على المنتج ده لسه — أول تعديل هيبان هنا.
        </p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {rows.map((row) => (
            <div key={row.id} style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", fontSize: "var(--text-13)" }}>
              <span style={{ fontWeight: 600 }}>{describeChange(row)}</span>
              <span style={{ color: "var(--text-secondary)" }}>{row.currency ?? ""}</span>
              <span style={{ color: "var(--text-secondary)" }}>{when(row.changed_at)}</span>
              <span style={{ color: "var(--text-secondary)" }}>{SOURCE[row.source ?? ""] ?? "تغيير"}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
