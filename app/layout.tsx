import type { Metadata } from "next";
import "./globals.css";
import "./fonts.css";
import { SUPABASE_URL } from "@/lib/config";

// كل صور المتاجر على أصل تاني (التخزين). أول طلب ليه بيدفع DNS + TLS من الأول، وده وقت بيقع على
// الصورة اللي هي أول حاجة الزائر بيشوفها. الاتصال بيتفتح مع أول بايت من المستند بدل ما يستنى
// المتصفح ما يلاقي `<img>`.
import { PRODUCT_NAME, APP_TAGLINE_AR } from "@/lib/config";

// Every screen here reads live data behind the user's session, so none of it is static.
// A prerendered page is cached at the edge for a year: after the next deploy its script
// chunks are gone, and the page stops loading until that cache entry expires. Rendering
// per request keeps the HTML and the chunks from the same build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: APP_TAGLINE_AR,
};


// A deploy replaces the chunk files under a page that is already open. The next navigation then fails
// with ChunkLoadError and the visitor sees a white screen until she reloads by hand. One automatic
// reload fixes it; the flag keeps a genuinely broken build from reloading in a loop.

const MEDIA_ORIGIN = (() => {
  try {
    return new URL(SUPABASE_URL).origin;
  } catch {
    return null;
  }
})();

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        {/* Both scripts are files under /public, not inline blocks: the enforced CSP on the app's own
            screens has no `unsafe-inline`, and a `src` on our own origin needs no nonce at all. */}
        <script src="/theme-boot.js" />
        <script src="/chunk-recovery.js" />
        {/* Both faces ship with the app from /fonts, so the runtime asks no font CDN for anything.
            Only the two files the first screen actually paints are preloaded. */}
        <link rel="preload" href="/fonts/plex-arabic-arabic-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/plex-arabic-arabic-700.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/alex-400_700-arabic.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        {/* The shop's pictures live on the storage origin, not on this one. Opening that connection
            here costs one line and saves the first picture its handshake. */}
        {MEDIA_ORIGIN ? (
          <>
            <link rel="preconnect" href={MEDIA_ORIGIN} crossOrigin="anonymous" />
            <link rel="dns-prefetch" href={MEDIA_ORIGIN} />
          </>
        ) : null}
      </head>
      <body className="min-h-full">
        {children}
      </body>
    </html>
  );
}
