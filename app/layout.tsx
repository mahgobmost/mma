import type { Metadata } from "next";
import "./globals.css";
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

const themeScript = `
try {
  var t = localStorage.getItem('theme');
  var dark = t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Both faces ship with the app from /fonts, so the runtime asks no font CDN for anything.
            Only the two files the first screen actually paints are preloaded. */}
        <link rel="preload" href="/fonts/plex-arabic-arabic-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/plex-arabic-arabic-700.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/alex-400_700-arabic.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full">
        {children}
      </body>
    </html>
  );
}
