// صفحة المتجر لما اللينك يبقى ميت.
//
// الـmiddleware بيعمل rewrite هنا بـstatus 404، فالصفحة دي بترندر بشكل المتجر والحالة صح. الصفحة
// اللي كانت بتترندر من الـnot-found boundary كانت بتقول «مش موجودة» وحالتها 200، وده بيعلم كل محرك
// بحث إن اللينك الميت صفحة شغالة.
//
// الصفحة بترسم الرسالة بنفسها بدل ما ترمي `notFound()`: الرمية دي هي اللي كانت بتخلي الـruntime
// يرجّع 200 مع صفحة الخطأ، فمفيش فايدة نكررها جوه rewrite هدفه أصلاً إنه يحمل الحالة.
import type { Metadata } from "next";
import Link from "next/link";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "الصفحة مش موجودة", robots: { index: false, follow: false } };

export default async function StoreNotFound({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <main dir="rtl" style={{ minHeight: "70vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <div style={{ display: "grid", gap: 12, textAlign: "center", maxWidth: "42ch" }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>الصفحة مش موجودة</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.8, color: "#555" }}>
          اللينك ده مش بتاع صفحة في المتجر. يمكن اللينك قديم أو فيه حرف غلط.
        </p>
        <Link href={`/s/${encodeURIComponent(slug)}`} style={{ justifySelf: "center", padding: "10px 18px", borderRadius: 10, background: "#111", color: "#fff", textDecoration: "none", fontSize: 14, fontWeight: 600 }}>
          ارجعي للمتجر
        </Link>
      </div>
    </main>
  );
}
