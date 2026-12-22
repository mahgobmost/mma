import type { NextConfig } from "next";

// Target: Cloudflare Workers (OpenNext). Server Actions, route handlers and
// middleware are available; there is no static export.
const nextConfig: NextConfig = {
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
