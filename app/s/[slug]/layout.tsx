// The gate for وضع الصيانة: the shop is closed to shoppers and open to whoever holds the key.
//
// A layout is the only place that wraps every store page without editing any of them — the storefront's
// own pages belong to the builder, and a flag that only half the pages honour is worse than none. The
// default is off: a page whose options carry no `maintenance` renders its children exactly as before, so
// deploying this file cannot close a shop.
//
// The key is Shopify's password page in the same shape: the owner opens the shop with a link that carries
// it, the link sets a cookie, and the cookie lasts until she changes the key.
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { storePage } from "../../../lib/store/page";
import { MAINTENANCE_BODY, MAINTENANCE_TITLE, maintenanceState, readMaintenance } from "../../../lib/storefront/maintenance";
import { STORE_KEY_COOKIE } from "../../../lib/storefront/maintenance-cookie";
import { GATE_COOKIE, gateCookieValid, gateSecret } from "../../../lib/storefront/password-gate";
import GateForm from "../../../components/store/gate-form";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // A shop that does not exist is the page's own answer, not this gate's: it must reach its own 404.
  const store = await storePage(slug).catch(() => null);
  if (!store) return children;
  const cookie = (await cookies()).get(STORE_KEY_COOKIE)?.value ?? null;
  if (maintenanceState(store.body?.options, cookie) === "closed") {
    const maintenance = readMaintenance(store.body?.options);
    return (
      <main dir="rtl" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "system-ui, sans-serif" }}>
        <div style={{ display: "grid", gap: 14, textAlign: "center", maxWidth: "46ch" }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 1 }}>{store.brand}</span>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>{MAINTENANCE_TITLE}</h1>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.9 }}>{maintenance.message ?? MAINTENANCE_BODY}</p>
        </div>
      </main>
    );
  }

  // The shop's own password, when it has one. Checked on the server against a signed cookie: the page
  // never compares a word, so nothing in the markup answers a guess.
  const gateCookie = (await cookies()).get(GATE_COOKIE)?.value ?? null;
  const open = await gateCookieValid({
    slug,
    options: store.body?.options,
    cookie: gateCookie,
    secret: gateSecret(),
  });
  if (!open) {
    return (
      <main dir="rtl" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "system-ui, sans-serif" }}>
        <div style={{ display: "grid", gap: 14, textAlign: "center", placeItems: "center", maxWidth: "46ch" }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 1 }}>{store.brand}</span>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>المتجر مقفول بكلمة سر</h1>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.9, color: "#475467" }}>اكتب كلمة السر اللي صاحب المتجر بعتهالك.</p>
          <GateForm slug={slug} accent="#0b3d2e" ink="#101828" />
        </div>
      </main>
    );
  }
  return children;
}
