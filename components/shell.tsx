"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { APP_NAME } from "@/lib/config";

const NAV = [
  { href: "/dashboard", label: "المشاريع" },
  { href: "/approvals", label: "الموافقات" },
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
    <div className="min-h-screen">
      <header className="app-header">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/dashboard/" className="flex items-center gap-2 text-sm font-bold">
              <span className="brand-mark" aria-hidden>م</span>
              <span>{APP_NAME}</span>
            </Link>
            <nav className="hidden items-center gap-1 sm:flex" aria-label="التنقل الرئيسي">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={`${item.href}/`}
                  className="nav-pill"
                  data-active={pathname.startsWith(item.href) ? "true" : "false"}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            {actions}
            <button onClick={signOut} className="btn btn-ghost">خروج</button>
          </div>
        </div>
        <nav className="flex items-center gap-1 border-t border-line px-4 py-1.5 sm:hidden" aria-label="التنقل الرئيسي">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={`${item.href}/`}
              className="nav-pill"
              data-active={pathname.startsWith(item.href) ? "true" : "false"}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-6 md:px-6 md:py-8">
        <h1 className="rise mb-5 text-ink dark:text-white">{title}</h1>
        {children}
      </main>
    </div>
  );
}
