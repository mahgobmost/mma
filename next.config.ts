import type { NextConfig } from "next";

// The build's identity, baked into the bundle so `/api/build` can answer "which commit is live?".
// Cloudflare Workers Builds sets these at build time; anywhere else they fall back to `dev`, so a
// local run never breaks on a missing variable.
const BUILD_COMMIT = process.env.WORKERS_CI_COMMIT_SHA || "dev";
const BUILD_BRANCH = process.env.WORKERS_CI_BRANCH || "dev";
const BUILT_AT = new Date().toISOString();

// Target: Cloudflare Workers (OpenNext). Server Actions, route handlers and
// middleware are available; there is no static export.
const nextConfig: NextConfig = {
  env: { BUILD_COMMIT, BUILD_BRANCH, BUILT_AT },
  // البصمة مش معلومة للعميل: `x-powered-by: Next.js` كان مكشوف على كل رد (مقيس ٢ يناير).
  // الهيدرات الأمنية مش هنا عن قصد — مصدرها الوحيد `lib/security/headers.ts`، واللي بيطبقها
  // `middleware.ts` على كل مسار، عشان يبقى فيه مكان واحد بيتعدّل ومكان واحد بيتقاس.
  poweredByHeader: false,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
