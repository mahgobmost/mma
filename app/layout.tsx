import type { Metadata } from "next";
import "./globals.css";
import { PRODUCT_NAME, APP_TAGLINE_AR } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";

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
        {/* The editor names IBM Plex Sans Arabic; naming a font is not loading it. These three lines
            are what actually fetches it, before the first paint of the text that needs it. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap"
        />
      </head>
      <body className="min-h-full">
        {children}
        <ThemeToggle />
      </body>
    </html>
  );
}
