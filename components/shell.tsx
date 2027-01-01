"use client";
// The frame: a light rail on the right (surface card + hairline, Shopify-admin style), a page header, a tab row for the current stage,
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
import { AuthGuard } from "@/components/auth-guard";
import { NAV_GROUPS, isStage, tabsFor } from "@/lib/nav";
import { humanWriteError } from "@/lib/ui/error-text";
import { forgetWorkspace } from "@/lib/workspaces/active";
import { forgetActiveProject } from "@/lib/projects/active";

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
                ? { fontWeight: 700, color: "var(--accent-text)", borderBottom: "2px solid var(--accent-solid)" }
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

const ICONS: Record<string, React.ReactNode> = {
  "/dashboard": <><path d="M3.5 10.5 12 3.8l8.5 6.7" /><path d="M5.6 9.6V19a1.2 1.2 0 0 0 1.2 1.2h3.4v-4.6h3.6v4.6h3.4A1.2 1.2 0 0 0 18.4 19V9.6" /></>,
  "/orders": <><path d="M6 3.6h9.2L18.4 7v13.4H6z" /><path d="M8.8 9h6.4M8.8 12.6h6.4M8.8 16.2h4" /></>,
  "/products": <><path d="M12 3.4 20 7.6v8.8L12 20.6 4 16.4V7.6z" /><path d="M4 7.6 12 12l8-4.4M12 12v8.6" /></>,
  "/pages": <><rect x="4.4" y="3.8" width="15.2" height="16.4" rx="2.2" /><path d="M8 8.6h8M8 12.2h8M8 15.8h5" /></>,
  "/studio": <><path d="M12 3.6 20.4 8 12 12.4 3.6 8z" /><path d="M3.6 12.4 12 16.8l8.4-4.4M3.6 16.4 12 20.8l8.4-4.4" /></>,
  "/shipping": <><path d="M2.8 6.6h10.4v9.2H2.8z" /><path d="M13.2 10.2h4l3 3v2.6h-7z" /><circle cx="6.6" cy="18.2" r="1.6" /><circle cx="17" cy="18.2" r="1.6" /></>,
  "/coupons": <><path d="M4 6.6h16v3.2a2.2 2.2 0 0 0 0 4.4v3.2H4v-3.2a2.2 2.2 0 0 0 0-4.4z" /><path d="M12.6 9.4v5.2" /></>,
  "/bi": <><path d="M4 19.4h16" /><path d="M7 19.4v-5.2M12 19.4V8.2M17 19.4v-8" /></>,
  "/settings": <><circle cx="12" cy="12" r="3.2" /><path d="M12 3.4v2.2M12 18.4v2.2M4.9 7.8l1.9 1.1M17.2 15.1l1.9 1.1M4.9 16.2l1.9-1.1M17.2 8.9l1.9-1.1" /></>,
  "/team": <><circle cx="9.2" cy="8.6" r="3" /><path d="M3.6 19.4c0-3 2.5-5.2 5.6-5.2s5.6 2.2 5.6 5.2" /><path d="M16 5.8a3 3 0 0 1 0 5.6M17.6 14.6c1.8.7 2.8 2.3 2.8 4.8" /></>,
  "/security": <><path d="M12 3.6 19 6v6c0 4-2.8 7-7 8.4C7.8 19 5 16 5 12V6z" /><path d="M9.2 12.2l2 2 3.6-3.8" /></>,
};

// A child row. Shopify does not put an icon on these: the parent carries the icon, the children are
// one quiet column under it, and the screen you are on is a soft pill of the brand colour.
function RailChild({ item, active, onClick, count }: { item: { href: string; label: string }; active: boolean; onClick?: () => void; count?: number }) {
  return (
    <Link
      href={`${item.href}/`}
      onClick={onClick}
      prefetch={false}
      aria-current={active ? "page" : undefined}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        marginInlineStart: 22,
        padding: "6px 10px",
        minHeight: 30,
        borderRadius: 8,
        fontSize: 12.5,
        fontWeight: active ? 600 : 500,
        color: active ? "var(--accent-text)" : "var(--text-secondary)",
        background: active ? "var(--accent-soft)" : "transparent",
        textDecoration: "none",
        transition: "background 200ms ease, color 200ms ease",
      }}
    >
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.label}</span>
      {count && count > 0 ? (
        <span style={{ marginInlineStart: "auto", minWidth: 18, height: 18, padding: "0 5px", borderRadius: 999, background: "var(--accent)", color: "var(--on-accent)", fontSize: 10.5, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{count > 99 ? "99+" : count}</span>
      ) : null}
    </Link>
  );
}

export function Shell({ children, title, actions }: { children: React.ReactNode; title: string; actions?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");

  useEffect(() => { setOpen(false); }, [pathname]);

  // The two numbers beside the rail, read when the screen changes and when the work changes.
  //
  // A badge that only refreshed on navigation kept saying «Approvals 1» after the approval was done —
  // the count was read before the click and never again. So the counter listens for the app's own
  // change notice and for the window regaining focus, which is when a merchant comes back from
  // approving something in another tab.
  useEffect(() => {
    let alive = true;
    const read = () => {
      void (async () => {
        const sb = supabase();
        const [pending, failed] = await Promise.all([
          sb.from("approvals").select("id", { count: "exact", head: true }).eq("status", "pending"),
          sb.from("jobs").select("id", { count: "exact", head: true }).eq("status", "failed"),
        ]);
        if (!alive) return;
        setCounts({ approvals: pending.count ?? 0, failed: failed.count ?? 0 });
      })().catch(() => undefined);
    };
    read();
    const onFocus = () => read();
    const onChange = () => read();
    window.addEventListener("focus", onFocus);
    window.addEventListener("mma-counts-change", onChange as EventListener);
    return () => {
      alive = false;
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("mma-counts-change", onChange as EventListener);
    };
  }, [pathname]);
  useEffect(() => {
    supabase().auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  const accountName = (email ? email.split("@")[0] : "") || "الحساب";

  async function signOut() {
    // الخروج كتابة على الجلسة زي أي كتابة: لو فشل لازم يقول. الشبكة المقطوعة كانت بتسيب المستخدم
    // شايف نفسه داخل وباين إنه داس خروج، أو أسوأ: تطلع منه الصفحة وهو لسه داخل على السيرفر.
    try {
      const out = await supabase().auth.signOut();
      if (out.error) {
        setSignOutNote(`الخروج مامشيش — ${humanWriteError(out.error, "جرّب تاني.")}`);
        return;
      }
      // The shop and the project go with the session: the next account on this browser starts from its own
      // memberships, not from the last person's pick.
      forgetWorkspace();
      forgetActiveProject();
      router.replace("/login/");
    } catch (thrown) {
      setSignOutNote(`الخروج مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    }
  }

  const [query, setQuery] = useState("");
  // Two numbers a merchant should never have to go looking for: approvals waiting on her, and work
  // that stopped. Read once on mount and on each navigation, not polled.
  const [signOutNote, setSignOutNote] = useState<string | null>(null);
  const [counts, setCounts] = useState<{ approvals: number; failed: number }>({ approvals: 0, failed: 0 });
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  // The shelf the screen belongs to is the one that starts open; the rest stay folded, so the rail is
  // five titles and one open list instead of thirty links at once.
  const activeShelf =
    NAV_GROUPS.find((group) => group.items.some((item) => isStage(pathname, item.href) || pathname === item.href || pathname.startsWith(`${item.href}/`)))?.title ??
    (NAV_GROUPS[0]?.title ?? "");

  const rail = (onNavigate?: () => void, showBrand = true) => (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      {showBrand ? (
        <div style={{ padding: "18px 18px 14px", borderBottom: "1px solid var(--border-hair)" }}>
          <Link href="/dashboard/" prefetch={false} style={{ display: "inline-flex", alignItems: "center", gap: 9, color: "var(--text-primary)", fontSize: 15.5, fontWeight: 800, letterSpacing: "0.2px", textDecoration: "none" }}>
            <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 26, height: 26, borderRadius: 8, background: "var(--accent-solid)", color: "var(--text-on-accent)", boxShadow: "0 6px 14px -8px var(--accent-solid)" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3.6 20.4 12 12 20.4 3.6 12z" />
                <path d="M12 8.4 15.6 12 12 15.6 8.4 12z" />
              </svg>
            </span>
            {PRODUCT_NAME}
          </Link>
        </div>
      ) : null}

      {/* The shelves: eight titles, every screen under one of them, a search over the whole list, and
          a group you can fold away. The rail is a map of the app, not a list of the last ten links. */}
      <div style={{ padding: "10px 10px 0" }}>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="دوّر على شاشة…"
          aria-label="بحث في القائمة"
          style={{
            width: "100%",
            minWidth: 0,
            boxSizing: "border-box",
            fontFamily: "var(--font-body)",
            fontSize: "var(--text-13)",
            color: "var(--text-primary)",
            background: "var(--surface-card)",
            border: "1px solid var(--border-hair)",
            borderRadius: 10,
            padding: "8px 11px",
            minHeight: 36,
            outlineOffset: 2,
          }}
        />
      </div>
      <nav aria-label="التنقل الرئيسي" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "10px 10px 18px", display: "grid", gap: 6, alignContent: "start" }}>
        {NAV_GROUPS.map((group) => {
          const items = query.trim()
            ? group.items.filter((item) => `${item.label} ${item.href}`.includes(query.trim()))
            : group.items;
          if (items.length === 0) return null;
          const open = query.trim() ? true : (folded[group.title] ?? group.title === activeShelf);
          // The parent row carries the icon and the name; it opens its children and it is the way into
          // the group's first screen, the way a Shopify rail behaves.
          const home = items[0];
          if (!home) return null;
          const here = items.some((item) => isStage(pathname, item.href) || pathname === item.href || pathname.startsWith(`${item.href}/`));
          return (
            <div key={group.title} style={{ display: "grid", gap: 1 }}>
              <div style={{ display: "flex", alignItems: "center", borderRadius: 10, background: here && !open ? "var(--surface-card)" : "transparent" }}>
                <Link
                  href={`${home.href}/`}
                  onClick={onNavigate}
                  // الـprefetch بيجيب هيكل المسار (بفضل `app/loading.tsx`) مش الصفحة كاملة، فالكليك
                  // بيلاقي إطار مرسوم على طول. الشاشات الثقيلة بتفضل تتحمّل عند فتحها.
                  prefetch
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 6px 8px 10px",
                    minHeight: 36,
                    borderRadius: 10,
                    textDecoration: "none",
                    fontFamily: "var(--font-body)",
                    fontSize: 13.5,
                    fontWeight: here ? 600 : 500,
                    color: here ? "var(--text-primary)" : "var(--text-secondary)",
                  }}
                >
                  <span aria-hidden="true" style={{ width: 20, height: 20, flexShrink: 0, display: "grid", placeItems: "center", color: here ? "var(--accent-text)" : "inherit", opacity: here ? 1 : 0.8 }}>
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{ICONS[home.href] ?? ICONS["/dashboard"]}</svg>
                  </span>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{group.title}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setFolded((was) => ({ ...was, [group.title]: !open }))}
                  aria-expanded={open}
                  aria-label={open ? `اطوي ${group.title}` : `افتحي ${group.title}`}
                  style={{ width: 30, height: 34, display: "grid", placeItems: "center", border: 0, background: "transparent", color: "var(--text-muted)", cursor: "pointer", borderRadius: 8 }}
                >
                  <span aria-hidden="true" style={{ display: "inline-block", transform: open ? "rotate(90deg)" : "none", transition: "transform 200ms ease", fontSize: 10 }}>▸</span>
                </button>
              </div>
              {open
                ? items.slice(1).map((item) => (
                    <RailChild
                      key={`${group.title}-${item.href}`}
                      item={item}
                      active={isStage(pathname, item.href) || pathname.startsWith(`${item.href}/`) || pathname === item.href}
                      onClick={onNavigate}
                      count={item.href === "/approvals" ? counts.approvals : undefined}
                    />
                  ))
                : null}
            </div>
          );
        })}
        {query.trim() && NAV_GROUPS.every((group) => group.items.filter((item) => `${item.label} ${item.href}`.includes(query.trim())).length === 0) ? (
          <p style={{ margin: "8px 12px", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش شاشة بالاسم ده.</p>
        ) : null}
      </nav>

      {/* The account stays put at the bottom while the list above scrolls. */}
      <div style={{ borderTop: "1px solid var(--border-hair)", padding: "12px 14px 14px", display: "grid", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
          <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 999, background: "var(--accent-soft)", color: "var(--accent-text)", display: "grid", placeItems: "center", fontSize: 12.5, fontWeight: 700, flexShrink: 0 }}>
            {accountName.slice(0, 1).toUpperCase()}
          </span>
          <span style={{ display: "grid", minWidth: 0 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{accountName}</span>
            <span style={{ fontSize: 11.5, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{email || "—"}</span>
          </span>
        </div>
        {signOutNote ? (
          <p role="status" style={{ margin: 0, fontSize: 11.5, lineHeight: 1.6, color: "var(--danger-text, #b42318)" }}>{signOutNote}</p>
        ) : null}
        <button
          onClick={signOut}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 34, borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-secondary)", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
        >
          خروج
        </button>
      </div>
    </div>
  );

  // The frame is the app's own: every screen behind it needs a session, so the guard lives here once
  // instead of in thirty screens that each had to remember. Without it a merchant whose session had ended
  // opened /products, the rail and the filters painted, and the empty catalogue read as «0 منتج» — the
  // reads came back empty because the policies matched nothing, not because the shop has no products.
  return (
    <AuthGuard>
    <div
      className="kit-canvas min-h-screen"
      style={
        {
          // One accent for the whole product, set once here: every screen inherits it, so the
          // dashboard and the storefront read as the same brand instead of two.
          // --accent is owned by globals.css (green-500). It used to be pinned to #1f3b2c here,
          // which is dark enough to read as black on a light rail and on the page hero.
          "--tint": "#eef2ee",
          "--soft": "#f4f2ee",
          color: "var(--text-primary)",
        } as CSSProperties
      }
    >
      <div className="mx-auto flex w-full max-w-[1400px]">
        <aside className="sticky top-0 hidden h-screen w-[272px] shrink-0 lg:block" style={{ background: "var(--sidebar-paper)", color: "var(--text-primary)", borderInlineEnd: "1px solid var(--border-hair)" }}>
          {rail()}
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 px-4 py-3 sm:px-6" style={{ background: "rgba(250,250,247,.85)", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", color: "#12161d", borderBottom: "1px solid var(--border-hair)" }}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  className="rounded-lg border px-2 py-1 text-sm lg:hidden"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)", minWidth: 34, minHeight: 34 }}
                  aria-label="افتح القائمة"
                  onClick={() => setOpen(true)}
                >
                  ☰
                </button>
                <h1 className="text-lg font-extrabold tracking-tight sm:text-xl" style={{ fontFamily: "var(--font-heading)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {title}
                </h1>
              </div>
              <div className="flex items-center gap-1.5">
                <Link
                  href="/notifications/"
                  prefetch={false}
                  aria-label="الإشعارات"
                  style={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 10, border: "1px solid var(--border-hair)", background: "var(--surface-card)", color: "var(--text-secondary)", textDecoration: "none" }}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6.5 10a5.5 5.5 0 0 1 11 0c0 4 1.4 5.4 1.4 5.4H5.1S6.5 14 6.5 10Z" />
                    <path d="M10.2 18.4a2 2 0 0 0 3.6 0" />
                  </svg>
                </Link>
                <ThemeToggle variant="inline" />
                <WorkspaceSwitcher />
                {actions}
              </div>
            </div>
          </header>

          <StageTabs pathname={pathname} />

          <main className="kit-main">{children}</main>
        </div>
      </div>

      {/* The drawer covers the screen: a strip of the page showing beside it read as a broken layout,
          so the scrim takes the whole width and the panel takes 86% of it from the right. */}
      <div
        aria-hidden={!open}
        /* The drawer's box was measuring 393 in a 390 viewport (left -3) and adding the only 3px of
           horizontal scroll on /run: the fixed box was sized from the page, not the viewport. It is
           pinned to the viewport width and clips its own translated panel. */
        /* Closed means gone from the page, not merely transparent: a disabled pointer on a full-screen
         * box at z-index 60 still sits over every screen, and a hit test that lands on it is a press that
         * reaches nothing. The hidden visibility takes it out of hit-testing and out of the tab order. */
        style={{ position: "fixed", inset: 0, width: "100vw", maxWidth: "100vw", overflow: "hidden", zIndex: 60, visibility: open ? "visible" : "hidden", pointerEvents: open ? "auto" : "none" }}
      >
        <div
          onClick={() => setOpen(false)}
          style={{ position: "absolute", inset: 0, background: "rgba(7,10,16,.48)", opacity: open ? 1 : 0, transition: "opacity 200ms ease" }}
        />
        <aside
          aria-label="قائمة التنقل"
          style={{
            position: "absolute", top: 0, bottom: 0, insetInlineStart: 0, width: "86%", maxWidth: 340,
            background: "var(--surface-card)", borderInlineEnd: "1px solid var(--border-hair)",
            transform: open ? "none" : "translateX(100%)", transition: "transform 200ms ease",
            display: "flex", flexDirection: "column", minHeight: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", borderBottom: "1px solid var(--border-hair)" }}>
            <strong style={{ color: "var(--text-primary)", fontSize: 14 }}>{PRODUCT_NAME}</strong>
            <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق القائمة" style={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 10, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-secondary)", cursor: "pointer" }}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            {rail(() => setOpen(false), false)}
          </div>
        </aside>
      </div>
    </div>
    </AuthGuard>
  );
}
