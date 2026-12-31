import type { Metadata } from "next";
// What a shared store link says before anyone opens it: the store's own name and its own headline.
//
// A customer forwards a shop link on WhatsApp, and the first thing the friend reads is this line. It
// must be the merchant's shop, not the platform the shop runs on — so the title is the brand name and
// the description is the headline the merchant wrote. When there is no headline, the description is
// what the store actually promises (cash on delivery, shipping to every governorate), never invented.
import { publicReader } from "../../lib/landing/public-reader";

export type StoreMeta = { brand: string; headline: string | null };

const FALLBACK_BRAND = "المتجر";
const PROMISE = "الدفع عند الاستلام، والشحن حسب المحافظة.";

export async function storeMeta(slug: string): Promise<StoreMeta> {
  const page = await publicReader()
    .from("landing_pages")
    .select("headline,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const body = (page.data as { body?: { facts?: { brandName?: string } } } | null)?.body;
  const headline = ((page.data as { headline?: string | null } | null)?.headline ?? "").trim();
  return { brand: body?.facts?.brandName?.trim() || FALLBACK_BRAND, headline: headline || null };
}

/** «اسم الحاجة · اسم المتجر» — the order a person reads it in, and the way a tab truncates it safely. */
export function withBrand(part: string | null, brand: string): string {
  const clean = part?.trim();
  return clean ? `${clean} · ${brand}` : brand;
}

/** The shop's own address, so a shared link and a canonical tag point at the shop, not at the app. */
export function storeBase(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://mma.mahgobmost.workers.dev").replace(/\/$/, "");
}

/**
 * What a link to a shop page looks like when it is pasted into WhatsApp or Facebook: the shop's name,
 * one line about it, and the product's own picture. Without this every shared link showed the app's
 * default card, which is the app's name and not the merchant's.
 */
export function storeShare(meta: StoreMeta, path: string, image?: string | null): Pick<Metadata, "alternates" | "openGraph" | "twitter"> {
  const url = `${storeBase()}/s/${path}`;
  const description = storeDescription(meta);
  const pictures = image ? [image.startsWith("http") ? image : `${storeBase()}${image.startsWith("/") ? "" : "/"}${image}`] : undefined;
  return {
    alternates: { canonical: url },
    openGraph: { title: meta.brand, description, url, siteName: meta.brand, type: "website", ...(pictures ? { images: pictures } : {}) },
    twitter: { card: pictures ? "summary_large_image" : "summary", title: meta.brand, description, ...(pictures ? { images: pictures } : {}) },
  };
}

export function storeDescription(meta: StoreMeta, part?: string | null): string {
  const clean = part?.trim();
  if (clean) return `${clean} — ${meta.brand}. ${PROMISE}`;
  return meta.headline ? `${meta.headline} ${PROMISE}` : `${meta.brand} — ${PROMISE}`;
}
