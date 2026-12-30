"use client";
// The frame: a vertical rail on the right, a dark page header, a tab row for the current stage,
// and content on cards.
//
// The owner asked for a sidebar like the flow tool he already uses, and for the rail to hold
// only what he works in: six stages plus the account section. The other screens still exist and
// still open by their links — they are the tabs of their stage, or internal tools outside the rail.
// Which screen sits in which stage is decided once, in lib/nav.ts, so the rail and the tabs cannot
// disagree about a name.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "@/lib/supabase";
import { PRODUCT_NAME } from "@/lib/config";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { SETTINGS, STAGES, isStage, tabsFor } from "@/lib/nav";

// The tabs of the stage the merchant is standing in. A tab is a link, not a pile: nothing of it —
// no code, no data — is fetched until she opens it, which is what prefetch={false} buys us here.
// The screen keeps its own URL, so a link to /copy still works and still lands on the same tab lit.
function StageTabs({ pathname }: { pathname: string }) {
  const tabs = tabsFor(pathname);
  if (tabs.length === 0) return null;
  return (
    <div className="border-b border-line bg-white">
      <nav
        aria-label="تابات المرحلة"
        className="mx-auto flex w-full max-w-[1400px] items-stretch gap-1 overflow-x-auto px-3 sm:px-5"
        style={{ scrollbarWidth: "none" }}
      >
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={`${tab.href}/`}
            prefetch={false}
            aria-current={tab.active ? "page" : undefined}
            className="shrink-0 whitespace-nowrap px-3 py-2.5 text-sm transition-colors"
            style={
              tab.active
                ? { fontWeight: 700, color: "#00163A", borderBottom: "2px solid #00163A" }
                : { color: "#6b7280", borderBottom: "2px solid transparent" }
            }
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function RailLink({ item, active, onClick }: { item: { href: string; label: string }; active: boolean; onClick?: () => void }) {
  return (
    <Link
      href={`${item.href}/`}
      onClick={onClick}
      // Every link in the frame is a prefetch Next would fire on load: eighteen requests before the
      // merchant has clicked anything, on an account metered per request. She is going to one of
      // these screens; the other twelve can wait until she does.
      prefetch={false}
      className="block rounded-xl px-3 py-2 text-sm transition-colors"
      style={active ? { background: "var(--sidebar-accent, #ffffff12)", fontWeight: 600, color: "var(--sidebar-accent-foreground, #ffffff)" } : { color: "var(--sidebar-foreground, #d5d8dc)", opacity: 0.8 }}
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
      <Link href="/dashboard/" prefetch={false} className="px-3 text-base font-extrabold tracking-tight" style={{ color: "var(--sidebar-accent-foreground, #ffffff)" }}>{PRODUCT_NAME}</Link>
      <nav aria-label="التنقل الرئيسي" className="flex flex-col gap-1">
        {STAGES.map((item) => <RailLink key={item.href} item={item} active={isStage(pathname, item.href)} onClick={onNavigate} />)}
      </nav>
      <div className="mt-2 pt-4" style={{ borderTop: "1px solid var(--sidebar-border, #ffffff17)" }}>
        <p className="mb-2 px-3 text-[11px] font-semibold" style={{ color: "var(--sidebar-foreground, #d5d8dc)", opacity: 0.6 }}>الحساب</p>
        <nav className="flex flex-col gap-1" aria-label="الإعدادات">
          {SETTINGS.map((item) => <RailLink key={item.href} item={item} active={pathname.startsWith(item.href)} onClick={onNavigate} />)}
        </nav>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 px-3">
        <button onClick={signOut} className="btn btn-quiet" style={{ color: "var(--sidebar-foreground, #d5d8dc)", borderColor: "var(--sidebar-border, #ffffff17)" }}>خروج</button>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen"
      style={
        {
          // One accent for the whole product, set once here: every screen inherits it, so the
          // dashboard and the storefront read as the same brand instead of two.
          "--accent": "#1f3b2c",
          "--tint": "#eef2ee",
          "--page": "#fbfaf8",
          "--soft": "#f4f2ee",
          background: "var(--page)",
          color: "#111111",
        } as CSSProperties
      }
    >
      <div className="mx-auto flex w-full max-w-[1400px]">
        <aside className="sticky top-0 hidden h-screen w-[272px] shrink-0 lg:block" style={{ borderLeftWidth: 1, background: "var(--sidebar, #070a10)", color: "var(--sidebar-foreground, #d5d8dc)", borderLeft: "1px solid var(--sidebar-border, #ffffff17)" }}>
          {rail()}
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 px-4 py-4 sm:px-6" style={{ background: "rgba(250,250,247,.85)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", color: "#13181f", borderBottom: "1px solid #e8e7e4" }}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  className="rounded-lg border px-2 py-1 text-sm lg:hidden"
                  style={{ borderColor: "#e7e3dc", color: "#111111" }}
                  aria-label="افتح القائمة"
                  onClick={() => setOpen(true)}
                >
                  ☰
                </button>
                <h1
                  className="text-xl font-extrabold tracking-tight sm:text-2xl"
                  // Two lines, then a cut. One line with an ellipsis turned a page name into
                  // «البراند برين — …uct» on a phone, which tells the reader nothing.
                  style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}
                >
                  {title}
                </h1>
              </div>
              <div className="flex items-center gap-2">
                <ThemeToggle variant="inline" />
                <WorkspaceSwitcher />
                {actions}
              </div>
            </div>
          </header>

          <StageTabs pathname={pathname} />

          <main className="px-4 pb-24 pt-5 sm:px-6">{children}</main>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0" style={{ background: "rgba(0,0,0,.45)" }} onClick={() => setOpen(false)} />
          <aside className="absolute right-0 top-0 h-full w-72 shadow-xl" style={{ background: "var(--sidebar, #070a10)" }}>
            {rail(() => setOpen(false))}
          </aside>
        </div>
      )}
    </div>
  );
}
