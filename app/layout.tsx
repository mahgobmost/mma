import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { APP_NAME } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";

const arabic = Cairo({ subsets: ["arabic", "latin"], variable: "--font-arabic", display: "swap" });

export const metadata: Metadata = {
  title: APP_NAME,
  description: "نظام تشغيل تسويقي بالوكلاء — برين واحد لكل المخرجات",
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
    <html lang="ar" dir="rtl" className={arabic.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full antialiased">
        {children}
        <ThemeToggle />
      </body>
    </html>
  );
}
