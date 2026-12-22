import type { Metadata } from "next";
import { Alexandria, IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { PRODUCT_NAME, APP_TAGLINE_AR } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";

const heading = Alexandria({ subsets: ["arabic", "latin"], variable: "--font-heading", weight: ["500", "600", "700"], display: "swap" });
const body = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], variable: "--font-body", weight: ["400", "500", "600"], display: "swap" });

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
    <html lang="ar" dir="rtl" className={`${heading.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        {children}
        <ThemeToggle />
      </body>
    </html>
  );
}
