// Anything under a store's path that is not one of its pages.
//
// This used to render a branded apology with a 200 status, which told every crawler that a dead link was
// a working page. It answers notFound() now — a real 404 — and the shop's own name, paper and ink are
// drawn by the not-found boundary beside this file, which reads the slug from the header the middleware
// sets for every /s/... request.
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "الصفحة مش موجودة", robots: { index: false, follow: false } };

export default async function StoreCatchAll() {
  notFound();
}
