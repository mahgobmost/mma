// «تتبع الطلب» — the page a customer opens when she lost the link and wants to know where her order is.
//
// The store's own theme and frame, the same as its other pages. The lookup itself lives in the form and
// the route behind it; this page only knows the store's name and look.
import { notFound } from "next/navigation";
import { publicReader } from "../../../../lib/landing/public-reader";
import { collectionsFor } from "../../collections";
import { FORM_PAGE_MAX } from "../../../../lib/store/widths";
import { applyOverrides, sectionPad, themeById } from "../../../../lib/store/themes";
import { Eyebrow, StoreFooter, StoreHeader } from "../../../../components/store/shell";
import { TrackForm } from "../../../../components/store/track-form";

export const dynamic = "force-dynamic";

export default async function TrackPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const store = page.data as { id: string; workspace_id: string; body?: { theme?: string; themeOverrides?: Record<string, string | number>; facts?: { brandName?: string }; options?: { contact?: { phone?: string; whatsapp?: string } } } } | null;
  if (!store) return notFound();

  const theme = applyOverrides(themeById(store.body?.theme), store.body?.themeOverrides);
  const brand = store.body?.facts?.brandName?.trim() || "المتجر";

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = Boolean(store.body?.options?.contact?.phone?.trim() || store.body?.options?.contact?.whatsapp?.trim());

  return (
    <div style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={await collectionsFor(store.workspace_id)} />
      <main style={{ flex: 1, width: "100%", maxWidth: FORM_PAGE_MAX, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
          <Eyebrow theme={theme}>{brand}</Eyebrow>
          <h1 style={{ margin: "10px 0 8px", fontSize: `clamp(26px, 5vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter }}>
            تتبع الطلب
          </h1>
          <p style={{ margin: 0, fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted }}>
            اكتبي رقم الأوردر والموبايل، وهنقولك أوردرك وصل لفين.
          </p>
        </section>
        <section style={{ padding: sectionPad(true) }}>
          <TrackForm slug={slug} theme={theme} />
        </section>
      </main>
      <StoreFooter slug={slug} brand={brand} theme={theme} hasContact={contactReady} />
    </div>
  );
}
