// What a crawler may read.
//
// The shop is public; everything behind a login is not, and a crawler that walks into the dashboard
// either wastes its budget on a redirect or indexes a screen nobody should land on from Google.
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://mma.mahgobmost.workers.dev").replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/s/"],
        disallow: [
          "/api/",
          "/dashboard", "/orders", "/products", "/customers", "/carts", "/returns", "/coupons",
          "/shipping", "/settings", "/themes", "/studio", "/run", "/runs", "/approvals", "/agents",
          "/report", "/reports/", "/inventory", "/purchases", "/notifications", "/domains", "/plugins",
          "/brand", "/project", "/playground", "/copy", "/distribution", "/outputs", "/plan", "/campaign",
          "/ask", "/onboarding", "/login",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
