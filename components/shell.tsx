"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { PRODUCT_NAME } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/dashboard", label: "المشاريع" },
  { href: "/brand", label: "البراند برين" },
  { href: "/company", label: "ذاكرة الشركة" },
  { href: "/playground", label: "الملعب" },
  { href: "/benchmarks", label: "البنشمارك" },
  { href: "/builder", label: "بناء وكيل" },
  { href: "/dashboard", label: "لوحة القيادة" },
  { href: "/plugins", label: "البلاگنز" },
  { href: "/graph", label: "خريطة البرين" },
  { href: "/kpi", label: "مؤشرات الأداء" },
  { href: "/ab", label: "اختبارات A/B" },
  { href: "/ask", label: "توليد البرين" },
  { href: "/copy", label: "الكوبي" },
  { href: "/landing", label: "اللاندينج" },
  { href: "/outputs", label: "المخرجات" },
  { href: "/approvals", label: "الموافقات" },
  { href: "/notifications", label: "الإشعارات" },
  { href: "/audit", label: "السجل" },
  { href: "/settings", label: "الإعدادات" },
];

export function Shell({ children, title, actions }: { children: React.ReactNode; title: string; actions?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  async function signOut() {
    await supabase().auth.signOut();
    router.replace("/login/");
  }
  return (
    <div className="app-frame">
      <div className="app-workspace">
      <header className="app-header">
        <div className="container-page flex items-center justify-between gap-6">
          <div className="flex items-center gap-8">
            <Link href="/dashboard/" className="wordmark py-3">{PRODUCT_NAME}</Link>
            <nav className="hidden items-center gap-6 sm:flex" aria-label="التنقل الرئيسي">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={`${item.href}/`}
                  className="nav-link"
                  data-active={pathname.startsWith(item.href) ? "true" : "false"}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            {actions}
            <ThemeToggle variant="inline" />
            <button onClick={signOut} className="btn btn-quiet">خروج</button>
          </div>
        </div>
        <div className="container-page flex gap-5 overflow-x-auto border-t border-line sm:hidden">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={`${item.href}/`}
              className="nav-link"
              data-active={pathname.startsWith(item.href) ? "true" : "false"}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </header>
      <main className="container-page pb-24 pt-8">
        <h1 className="rise mb-6">{title}</h1>
        {children}
      </main>
      </div>
    </div>
  );
}
