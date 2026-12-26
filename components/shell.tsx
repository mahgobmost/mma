"use client";
// The frame: a vertical rail on the right, a dark page header, content on cards.
//
// The owner asked for a sidebar like the flow tool he already uses, and for the rail to hold
// only what he works in: seven working screens plus the performance numbers. The other screens
// still exist and still open by their links — they are just not in the rail.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { PRODUCT_NAME } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";

// One flow, six stages. Everything else is a tab inside its stage, a section of settings, or an
// internal tool that opens by its link and is not a merchant's job.
const STAGES: Array<{ href: string; label: string; hint: string }> = [
  { href: "/projects", label: "المشروع", hint: "اختاري المشروع وابدئي" },
  { href: "/brand", label: "البراند برين", hint: "الحقائق اللي كل حاجة بتتبني عليها" },
  { href: "/run", label: "المحتوى", hint: "السلسلة والكوبي" },
  { href: "/landing", label: "اللاندنج", hint: "الصفحة والإديتور" },
  { href: "/orders", label: "الأوردرات", hint: "الطلبات والدفع عند الاستلام" },
  { href: "/bi", label: "القياس", hint: "الأرقام والتعلّم" },
];

const SETTINGS: Array<{ href: string; label: string }> = [
  { href: "/settings", label: "إعدادات" },
  { href: "/team", label: "الفريق" },
  { href: "/security", label: "الأمان" },
];

// Which screens belong to which stage. A page keeps its link; it just lights up its stage.
const STAGE_PAGES: Record<string, string[]> = {
  "/projects": ["/projects", "/project", "/onboarding", "/dashboard", "/plan", "/decisions"],
  "/brand": ["/brand", "/ask", "/graph", "/company", "/assets"],
  "/run": ["/run", "/runs", "/chain", "/copy", "/campaign", "/outputs", "/queue", "/peers"],
  "/landing": ["/landing", "/pages", "/studio"],
  "/orders": ["/orders", "/cod"],
  "/bi": ["/bi", "/kpi", "/ceo", "/learning", "/experiments", "/ab", "/report"],
};

function isStage(pathname: string, stage: string): boolean {
  const pages = STAGE_PAGES[stage] ?? [stage];
  return pages.some((page) => pathname === page || pathname.startsWith(`${page}/`));
}

function RailLink({ item, active, onClick }: { item: { href: string; label: string }; active: boolean; onClick?: () => void }) {
  return (
    <Link
      href={`${item.href}/`}
      onClick={onClick}
      className="block rounded-xl px-3 py-2 text-sm transition-colors"
      style={active ? { background: "var(--soft, #f3f4f6)", fontWeight: 700 } : undefined}
    >
      {item.label}
    </Link>
  );
}

export function Shell({ children, title, actions }: { children: React.ReactNode; title: string; actions?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);

  useEffect(() => { setOpen(false); }, [pathname]);

  async function signOut() {
    await supabase().auth.signOut();
    router.replace("/login/");
  }

  const rail = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link href="/dashboard/" className="px-3 text-base font-extrabold tracking-tight">{PRODUCT_NAME}</Link>
      <nav aria-label="التنقل الرئيسي" className="flex flex-col gap-1">
        {STAGES.map((item) => <RailLink key={item.href} item={item} active={isStage(pathname, item.href)} onClick={onNavigate} />)}
      </nav>
      <div className="mt-2 border-t border-line pt-4">
        <p className="mb-2 px-3 text-[11px] font-semibold text-muted">إعدادات</p>
        <nav className="flex flex-col gap-1" aria-label="الإعدادات">
          {SETTINGS.map((item) => <RailLink key={item.href} item={item} active={pathname.startsWith(item.href)} onClick={onNavigate} />)}
        </nav>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 px-3">
        <ThemeToggle variant="inline" />
        <button onClick={signOut} className="btn btn-quiet">خروج</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: "var(--page, #f7f8fa)" }}>
      <div className="mx-auto flex w-full max-w-[1400px]">
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-l border-line bg-white lg:block" style={{ borderLeftWidth: 1 }}>
          {rail()}
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 px-4 py-3 sm:px-6" style={{ background: "#111827", color: "#fff" }}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  className="rounded-lg border px-2 py-1 text-sm lg:hidden"
                  style={{ borderColor: "rgba(255,255,255,.28)" }}
                  aria-label="افتح القائمة"
                  onClick={() => setOpen(true)}
                >
                  ☰
                </button>
                <h1 className="truncate text-lg font-bold">{title}</h1>
              </div>
              <div className="flex items-center gap-2">
                <WorkspaceSwitcher />
                {actions}
              </div>
            </div>
          </header>

          <main className="px-4 pb-24 pt-5 sm:px-6">{children}</main>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0" style={{ background: "rgba(0,0,0,.45)" }} onClick={() => setOpen(false)} />
          <aside className="absolute right-0 top-0 h-full w-72 bg-white shadow-xl">
            {rail(() => setOpen(false))}
          </aside>
        </div>
      )}
    </div>
  );
}
