// صفحة المتجر لما اللينك يبقى ميت.
//
// الـmiddleware بيعمل rewrite هنا بـstatus 404، فالصفحة دي بترندر بشكل المتجر والحالة صح. الصفحة
// اللي كانت بتترندر من الـnot-found boundary كانت بتقول «مش موجودة» وحالتها 200، وده بيعلم كل محرك
// بحث إن اللينك الميت صفحة شغالة.
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "الصفحة مش موجودة", robots: { index: false, follow: false } };

export default async function StoreNotFound(): Promise<never> {
  notFound();
}
