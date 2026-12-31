"use client";
// Reviews: the shelf a shopper's own words will land on.
//
// WooCommerce has it and we do not hold a single review yet, so the screen says exactly that instead
// of printing a rating out of thin air. Nothing here invents a customer, a star or a count.
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Card, EmptyState, PageHeader } from "@/components/ui/kit";

function ReviewsPage() {
  return (
    <Shell title="المراجعات">
      <PageHeader
        eyebrow="المنتجات"
        title="المراجعات"
        description="تقييمات العملاء على المنتجات. بتظهر هنا أول ما عميل يقيّم منتج من صفحته — مفيش تقييم بنكتبه إحنا."
      />
      <Card>
        <EmptyState
          art="generic"
          title="مفيش مراجعات لسه"
          description="المتجر مفيهوش تقييم واحد لحد الآن. أول ما تقييم يوصل، هتلاقي هنا المنتج وعدد النجوم والكلام اللي كتبه العميل."
          action={
            <Link href="/products/" prefetch={false} style={{ display: "inline-flex", alignItems: "center", minHeight: 40, padding: "0 18px", borderRadius: 10, border: "1px solid var(--border-default)", color: "var(--text-primary)", textDecoration: "none", fontSize: 13, fontWeight: 600 }}>
              افتحي المنتجات
            </Link>
          }
        />
      </Card>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <ReviewsPage />
    </AuthGuard>
  );
}
