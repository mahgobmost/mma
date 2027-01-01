// A store's front page: the hero, then the products it actually holds.
//
// The frame (header, navigation, footer) is shared with the product page so the two cannot drift
// apart. Nothing here invents a product, a price or a picture: a row without a price says so, and a
// store with no products says that instead of showing an empty grid.
import { egp, shopCurrency, shownPrice } from "../../../lib/store/money";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StoreNotFound } from "../../../components/store/not-found";
import { publicReader } from "../../../lib/landing/public-reader";
import { storeCurrency, storeOptions, storePixels } from "../pixels";
import { StorePixels } from "../../../components/store/pixels";
import { StoreIntro } from "../../../components/store/intro";
import { OfferPopupCard } from "../../../components/store/offer-popup";
import { popupHasOffer, storePopup } from "../../../lib/store/offer-popup";
import { collectionsFor } from "../collections";
import { storeMeta, storeDescription, storeShare, withBrand } from "../metadata";
import { storePath } from "../../../lib/store/slice";
import { TITLE_GAP, withAlpha } from "../../../lib/store/themes";
import { sectionSpaceStyle } from "../../../lib/store/section-space";
import { resolveTheme } from "../../../lib/theme/tokens";
import { storeMotion, storePage } from "../../../lib/store/page";
import { storeCopy } from "../../../lib/store/copy";
import { introImagesFor, readIntro } from "../../../lib/store/intro";
import { bestsellers, deliveredCounts, productCountLabel } from "../../../lib/store/bestsellers";
import { Eyebrow, StoreFooter, StoreHeader } from "../../../components/store/shell";
import { StoreHero } from "../../../components/store/hero";
import { HeroSlider } from "../../../components/store/hero-slider";
import { readBanners } from "../../../lib/store/banners";
import { StoreSections } from "../../../components/store/sections";
import { readSections } from "../../../lib/store/page-sections";
import { StoreMarquee } from "../../../components/store/marquee";
import { OfferCards } from "../../../components/store/offer-cards";
import { CategoryCircles } from "../../../components/store/category-circles";
import { StoreBottomBar } from "../../../components/store/bottom-bar";
import { ProductImage } from "../../../components/store/product-image";
import { Shelf } from "../../../components/store/shelf";
import { ReviewsCarousel } from "../../../components/store/reviews-carousel";
import { QuickAdd } from "../../../components/store/quick-add";
import { NO_REVIEWS_LINE, allFree, storeFaqs, storeFeatures } from "../../../lib/store/sections";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  // الـ404 بيتقرر هنا قبل ما الجسم يبدأ يتمرر. `notFound()` من جسم الصفحة كان بيرجّع 200 مع صفحة
  // «مش موجودة» على الـruntime ده (مقيس: `/s/<slug>` مجهول = 200 · 28KB)، ومحرك بحث بيقرا 200 على
  // لينك ميت بيفضل يفهرسه. القرار في `generateMetadata` بيوصل مع الحالة الصح.
  const [exists, meta] = await Promise.all([storePage(slug).catch(() => null), storeMeta(slug)]);
  if (!exists) notFound();
  return { title: meta.brand, description: storeDescription(meta), ...storeShare(meta, slug) };
}

type ProductRow = { id: string; name: string; price: number | null; sale_price?: number | null; displayed_price?: number | null; currency: string | null; image_url: string | null; created_at?: string | null; collection?: string | null };

export default async function StorePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams?: Promise<{ theme?: string }> }) {
  const { slug } = await params;
  // A look can be tried without publishing it: `?theme=impact` renders this store in that theme and
  // writes nothing. A merchant comparing five looks should not have to publish each one to see it, and
  // an unlisted theme name falls back to the page's own rather than to a blank page.
  const preview = (await searchParams)?.theme ?? null;
  // One read for the whole store: the brand, the look, and whether a contact link is worth showing.
  // The home page keeps its own composition (the hero runs edge to edge above the products), so it
  // takes the read and the tokens without the shared frame.
  const store = await storePage(slug, preview);
  // A shop that was never published is not a shop yet: no catalogue, no prices, no page in Google.
  // The merchant sees it in the studio while she prepares it; a visitor gets the shop's own 404.
  if (!store) return notFound();
  // A draft is not a missing page: the shop exists and is being prepared, and the visitor is told
  // that instead of «مفيش حاجة هنا». The check comes before the reads below: a draft needs none of them.
  if (!store.published) return <StoreNotFound slug={slug} kind="draft" theme={store.theme} brand={store.brand} hasContact={store.hasContact} />;
  const { brand, theme } = store;
  // The number the merchant published for her shop. No number, no button: the header and the footer
  // draw nothing rather than a link that goes nowhere.
  const whatsapp = store.body?.options?.contact?.whatsapp ?? null;
  // The published overrides, resolved into every variable the storefront paints with. Until this line
  // the store read the preset alone, so a colour or a size saved in the theme editor was stored and
  // never reached a page: the controls moved, the shop did not.
  // A page published before the theme was written to the top of `body` carries its overrides under
  // `options`. Reading only the top level dropped them the day the write was fixed — and the pages that
  // were edited before it (`sfha-akhtbar-al-403`, `qa-zit-alord`) would have lost their colours silently.
  const storedOverrides = store.body.themeOverrides ?? (store.body.options as { themeOverrides?: unknown } | undefined)?.themeOverrides ?? null;
  const resolved = resolveTheme(theme as unknown as Parameters<typeof resolveTheme>[0], storedOverrides as Parameters<typeof resolveTheme>[1]);
  const sb = publicReader();
  // The count is read when the shop has one. The column arrives with the inventory migration, and a
  // storefront that names a column the database does not have yet fails whole — which is exactly how the
  // shop lost its products once: a query that asked for `stock` on a database without it returned an
  // error, and the page showed «Could not load the products» over an empty shelf. So the wide read is
  // tried first and the plain read carries the shop if it fails.
  const COLUMNS = "id,name,price,sale_price,displayed_price,currency,image_url,created_at,collection";
  const readProducts = (columns: string) =>
    sb.from("store_products").select(columns).eq("workspace_id", store.workspace_id).eq("active", true).limit(24);
  // `deleted_at` is asked for only in the wide read: on a database that does not have the column yet the
  // wide read fails and the plain one carries the shop, exactly like `stock` above.
  const readCatalogue = async () => {
    const wide = await readProducts(`${COLUMNS},stock,deleted_at`);
    return wide.error ? await readProducts(COLUMNS) : wide;
  };
  // Six reads, one wait. The page used to sit through them one after the other — currency, then the
  // shelf, then the sold counts, then the groups, then the motion settings, then the pixels — and every
  // one of those round trips happened before the first byte of HTML, which is before the browser can
  // even ask for the hero picture. Nothing below depends on another's answer, so they all start now.
  // عملة المتجر من نفس المكان اللي `/settings` بيكتب فيه. المنتج بيحمل عملته هو كبديل، والجنيه آخر
  // واحد. الرمز للعرض بس — الأرقام ماتتحولش بسعر صرف.
  // What actually sold, for the one shelf that claims it. Delivered orders only: an order placed and not
  // delivered is not demand yet, and a cancelled one is the opposite of it.
  const [shopCurrencyCode, products, sold, groups, motion, pixels] = await Promise.all([
    storeCurrency(slug),
    readCatalogue(),
    sb
      .from("landing_orders")
      .select("product_id,quantity")
      .eq("landing_id", store.id)
      .eq("status", "delivered")
      .limit(500),
    collectionsFor(store.workspace_id),
    storeMotion(slug),
    storePixels(slug),
  ]);
  const rows = ((products.data ?? []) as unknown as Array<ProductRow & { deleted_at?: string | null }>).filter(
    (row) => !row.deleted_at,
  );
  // A failed read is not a reason to claim a ranking: no orders known, no shelf.
  const bestSellers = sold.error ? [] : bestsellers(rows, deliveredCounts((sold.data ?? []) as Array<{ product_id?: string | null; quantity?: number | null }>));

  // Everything below the products is read from the store's own numbers: how many products it holds,
  // what it charges to ship where, and the one banner line the merchant wrote. Nothing is invented.
  const writtenHero = (store.body.options as { hero?: { headline?: unknown; eyebrow?: unknown; line?: unknown } } | undefined)?.hero;
  const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
  const heroWritten = { headline: text(writtenHero?.headline), eyebrow: text(writtenHero?.eyebrow), line: text(writtenHero?.line) };
  // النصوص اللي التاجر كتبها في اللوحة بتغلب نص الصفحة القديم، والافتراضي آخر واحد.
  const copy = storeCopy(storedOverrides as Parameters<typeof storeCopy>[0]);
  const heroHeadline = copy.heroTitle ?? heroWritten.headline ?? brand;
  const heroEyebrow = heroWritten.eyebrow ?? "أهلاً بيك";
  const shipping = store.body.options?.shipping ?? null;
  const offer = store.body.options?.offer?.trim() || null;
  const free = allFree(shipping);
  // «من X ج.م» above the fold, and X is read from this shop's own catalogue — never a number typed into a
  // banner. A shop with nothing priced says nothing: an empty price is not «من 0».
  const fromPrice = rows.reduce<number | null>((min, row) => {
    const price = shownPrice(row);
    if (price === null || !Number.isFinite(price) || price <= 0) return min;
    return min === null ? price : Math.min(min, price);
  }, null);
  const returnsDaysRaw = store.body?.options?.returnsDays ?? null;
  const returnsDays = typeof returnsDaysRaw === "number" && Number.isFinite(returnsDaysRaw) && returnsDaysRaw > 0 ? Math.round(returnsDaysRaw) : null;
  // The banner's own two lines. The merchant writes them in options.hero; without her words the shop
  // uses its own voice, and never a count of products or governorates.
  const heroLine = copy.heroLine ?? heroWritten.line ?? "اتفرج على اللي في المتجر، واختار اللي يعجبك.";
  // نصوص الهيرو من اللوحة بتغلب البانر. قبل كده، متجر مليان بانرات كان بيترسم بالبانر بس، والحقول
  // التلاتة (عنوان/سطر/زرار) بتتحفظ وتوصل للصفحة ومحدش بيرسمها. القاعدة: كلمة التاجر أولًا، والبانر
  // هو اللي بيتشال لما تكتب.
  const heroHasCopy = Boolean(copy.heroTitle || copy.heroLine || copy.heroCta);
  // إعدادات الإنترو من نفس اللوحة: ستايل · عدد صور · مصدرها · اللوجو · لون الخلفية.
  const storeIntro = readIntro(storedOverrides as Parameters<typeof readIntro>[0]);

  // المجموعات والحركة اتقراوا فوق مع باقي القرايات — قراية واحدة للاتنين.
  const offerPopup = storePopup(storedOverrides as Parameters<typeof storePopup>[0]);
  // «شوف الكل» بيروح للكتالوج الكامل. كان بيرجّع للرئيسية لما مفيش مجموعة — يعني زرار بيقول «شوف
  // الكل» ومش بيعرض كل حاجة. الصفحة نفسها بتحمل المجموعات كفلتر.
  const viewAllHref = storePath(slug, "products");

  // The editorial block: one wide picture with one line on it. The merchant writes it in
  // options.editorial {image, title, line}; without an image, the shop's own second product photo
  // carries it. It used to be built here and rendered nowhere, so a merchant who wrote a picture and
  // a line saw neither. It renders only when she wrote one of the three: a shop that never wrote one
  // keeps its plain shelf, and no banner is invented for it.
  const writtenEditorial = (store.body?.options as { editorial?: { image?: unknown; title?: unknown; line?: unknown } } | undefined)?.editorial;
  const wroteEditorial = [writtenEditorial?.image, writtenEditorial?.title, writtenEditorial?.line].some(
    (value) => typeof value === "string" && value.trim() !== "",
  );
  const secondRow = rows[1] ?? null;
  const editorialImage = typeof writtenEditorial?.image === "string" && writtenEditorial.image.trim()
    ? writtenEditorial.image.trim()
    : secondRow?.image_url ?? null;
  const editorial = wroteEditorial && editorialImage
    ? {
        image: editorialImage,
        title: typeof writtenEditorial?.title === "string" && writtenEditorial.title.trim()
          ? writtenEditorial.title.trim()
          : brand,
        line: typeof writtenEditorial?.line === "string" && writtenEditorial.line.trim() ? writtenEditorial.line.trim() : null,
      }
    : null;

  // One tile per collection, with its own picture and its own count. The count is the shop's own
  // catalogue, not a claim: it is how many products the group actually holds right now.
  const groupTiles = groups
    .map((name) => {
      const inGroup = rows.filter((row) => (row.collection ?? "").trim() === name);
      const withPhoto = inGroup.find((row) => Boolean(row.image_url));
      return withPhoto ? { name, image: withPhoto.image_url as string, count: inGroup.length } : null;
    })
    .filter((tile): tile is { name: string; image: string; count: number } => tile !== null);

  // The banners the merchant filled in on the themes screen. Empty means the single-picture hero.
  // صف لكل مجموعة، بحد أقصى ٦ زي المرجع. المجموعة اللي مفيهاش منتجات مش بتترسم.
  const collectionRows = groups
    .map((name) => ({ name, items: rows.filter((row) => (row.collection ?? "").trim() === name) }))
    .filter((group) => group.items.length > 0)
    .slice(0, 6);
  const banners = readBanners(store.body?.options);
  const sectionInput = { slug, productCount: rows.length, shipping, offer };
  const features = storeFeatures(sectionInput);
  const faqs = storeFaqs(sectionInput);

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = store.hasContact;

  return (
    <div className="st-page" data-store={slug} dir="rtl" lang="ar" style={{ ...resolved.vars, background: resolved.theme.paper, color: resolved.theme.ink, fontFamily: resolved.theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" } as unknown as React.CSSProperties}>
      {/* The shop's name as the page's one h1. The wordmark in the header is a picture of a name, so a
          visitor on a screen reader started the page with no heading at all. */}
      <h1 style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 }}>{brand}</h1>
      <StoreHeader menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={groups} collectionTiles={groupTiles.map((tile) => ({ name: tile.name, image: tile.image }))} whatsapp={whatsapp} returnsDays={store.body?.options?.returnsDays ?? null} announce={copy.announce} />
      <StorePixels pixels={pixels} />
      {/* الإنترو: صور المتجر اللي الهوم هيعرضها بعد لحظة، بتتحرك أول ما الصفحة تفتح. مرة واحدة في
          الجلسة، وبتتخطى بأي دوس، وبتقف خالص لو المستخدم طالب حركة أقل. */}
      {/* بوب-أب الخصم: بيظهر بعد أول رسم، مرة في الجلسة، وبس لو فيه كود. */}
      {popupHasOffer(offerPopup) ? (
        <OfferPopupCard slug={slug} popup={offerPopup} theme={theme} currency={shopCurrencyCode} />
      ) : null}
      {/* الإنترو بيتحمل دايمًا — حتى وهو مقفول — عشان يعلن للبوب-أب إنه خلص. الطبقتين مش بيتلاقوا:
          الإنترو يختفي بالكامل، والصفحة تستقر، وبعد 400ms البوب-أب. */}
      <StoreIntro
        enabled={motion.intro}
        slug={slug}
        images={introImagesFor(storeIntro, rows.map((row) => row.image_url).filter((url): url is string => Boolean(url)))}
        ms={motion.introMs}
        accent={theme.accent}
        paper={theme.paper}
        brand={brand}
        style={storeIntro.style}
        logo={storeIntro.logo}
        bg={storeIntro.bg}
        spinSeconds={storeIntro.spinSeconds}
        spinDirection={storeIntro.spinDirection}
      />
      {/* A merchant with more than one thing to say gets banners; a shop that never wrote one keeps its
          single picture, so no page that already works changes shape. */}
      {banners.length && !heroHasCopy ? (
        <HeroSlider banners={banners} theme={theme} brand={brand} />
      ) : (
        <StoreHero
          brand={brand}
          // The banner speaks in the shop's voice, not the dashboard's: a brand sentence, one line under
          // it, and nothing counted. A product count and a shipping rate belong on the product page, not
          // in the first thing a shopper reads.
          headline={heroHeadline}
          eyebrow={heroEyebrow}
          theme={theme}
          products={rows}
          line={heroLine}
          fromPrice={fromPrice}
          currency={shopCurrencyCode}
          cta={copy.heroCta}
        />
      )}
      {/* الماركي تحت الهيرو زي المرجع: أول حاجة بعد الفتحة، قبل كروت العروض. */}
      <StoreMarquee
        theme={theme}
        items={[
          "الدفع عند الاستلام",
          free ? "شحن مجاني" : "الشحن حسب المحافظة",
          ...(returnsDays ? [`استرجاع خلال ${returnsDays} يوم`] : []),
          "من غير حساب",
        ]}
      />
      {/* أربع كروت عروض، وكروت أقسام دايرية: اللي المرجع بيبدأ بيهم قبل صفوف المنتجات. */}
      <OfferCards products={rows} slug={slug} theme={theme} currency={shopCurrencyCode} />
      <CategoryCircles tiles={groupTiles} slug={slug} theme={theme} />
      <main style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        {/* The shopper never reads an error. A failed read and an empty shelf look the same from the
            outside — the shop is not showing its products yet — and a shopper who sees
            «Could not load the products» learns only that the site is broken. The retry above already
            covers the one failure that is transient; anything left is a state, not a message. */}
        {!rows.length ? (
          <p style={{ marginTop: 24, fontSize: 14, color: theme.muted }}>المتجر بيجهّز نفسه — المنتجات هتظهر هنا بعد شوية.</p>
        ) : null}

        {/* The reference shop's own order, top to bottom: new arrivals, then the pieces the merchant
            wants to lead with, then the two rooms of the shop, then the whole shelf. Every title here
            is one a cash-on-delivery shop can stand behind — «الأكتر طلبًا» is her choice, not a sales
            figure, and no count is printed anywhere. */}
        {/* The merchant's own wide picture, with her own line on it. Above the shelf because that is
            where she put it in her page: the first thing a shopper reads after the banner. */}
        {editorial ? (
          <section style={sectionSpaceStyle("products", "clamp(32px, 5vw, 64px)")}>
            <div style={{ position: "relative", overflow: "hidden", borderRadius: 2 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={editorial.image}
                alt={editorial.title}
                loading="lazy"
                decoding="async"
                style={{ width: "100%", height: "clamp(240px, 34vw, 420px)", objectFit: "cover", objectPosition: "center", display: "block" }}
              />
              {/* التعتيم بلون حبر الثيم مش أسود محروق: الصورة تفضل واضحة، والنص يبقى مقروء من ناحية الكلام. */}
              <span
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `linear-gradient(to top, ${withAlpha(theme.ink, 0.58)}, ${withAlpha(theme.ink, 0.14)} 55%, ${withAlpha(theme.ink, 0)})`,
                }}
              />
              <div style={{ position: "absolute", insetInline: 24, bottom: 24, color: "#fff", display: "grid", gap: 6 }}>
                <span style={{ fontFamily: theme.fontDisplay, fontSize: "clamp(20px, 3vw, 30px)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.2 }}>{editorial.title}</span>
                {editorial.line ? <span style={{ fontSize: 15, lineHeight: 1.6, maxWidth: "48ch" }}>{editorial.line}</span> : null}
              </div>
            </div>
          </section>
        ) : null}

        {collectionRows.length ? (
          collectionRows.map((group) => (
            <Shelf
              key={group.name}
              currency={shopCurrencyCode}
              title={group.name}
              items={group.items}
              slug={slug}
              theme={theme}
              snap
              viewAllHref={storePath(slug, `collection/${encodeURIComponent(group.name)}`)}
              viewAllLabel="شوف الكل"
            />
          ))
        ) : (
          <Shelf currency={shopCurrencyCode} id="products" title="وصل حديثًا" items={rows.slice(0, 4)} slug={slug} theme={theme} viewAllHref={viewAllHref} viewAllLabel="شوف الكل" />
        )}
        {/* Only from delivered orders, and only when there are two of them to rank: the shelf used to be
            `rows.slice(4, 8)` — the fourth to eighth product in whatever order the read came back in —
            under a title that says people buy these most. */}
        {bestSellers.length ? <Shelf currency={shopCurrencyCode} title="الأكتر طلبًا" items={bestSellers} slug={slug} theme={theme} spaceKey="featured" /> : null}

        <Shelf currency={shopCurrencyCode} title="كل الرف" items={rows} slug={slug} theme={theme} />

        {/* كمّل اللوك: a real section, and only when the shop holds enough to make one. Two
            products are the minimum for a pair; with fewer the block would repeat the shelf above it. */}
        {rows.length >= 2 ? (
          <section style={{ ...sectionSpaceStyle("products", "clamp(32px, 5vw, 64px)"), borderTop: `1px solid ${theme.line}` }}>
            <Eyebrow theme={theme}>كمّل اللوك</Eyebrow>
            <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.6, color: theme.muted, maxWidth: "52ch" }}>
              قطعتين أو تلاتة بيكمّلوا بعض — مختارين من رفّ المتجر نفسه.
            </p>
            <ul className="st-grid" style={{ listStyle: "none", padding: 0, margin: `${TITLE_GAP} 0 0`, justifyItems: "stretch" }}>
              {rows.slice(-3).map((product) => (
                <li key={product.id} className="st-tile">
                  <Link href={storePath(slug, `p/${product.id}`)} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
                    <div className="st-tile-media">
                      <ProductImage src={product.image_url} name={product.name} theme={theme} ratio={theme.grid.ratio} radius="0" />
                      {shownPrice(product) === null ? null : (
                        <div className="st-tile-add">
                          <QuickAdd slug={slug} productId={product.id} theme={theme} hasVariants={false} />
                        </div>
                      )}
                    </div>
                    <div style={{ padding: "10px 0 0" }}>
                      <strong data-bidi="auto" className="st-tile-name st-display">{product.name}</strong>
                      <span className="st-tile-price st-num">{shownPrice(product) === null ? "السعر على الصفحة" : egp(shownPrice(product), shopCurrency(shopCurrencyCode, product.currency))}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Reviews: the same strip the reference shop runs, filled only from real reviews. */}
        <ReviewsCarousel theme={theme} items={[]} />
      </main>
      <StoreSections theme={theme} features={features} faqs={faqs} offer={offer} sections={readSections(store.body.sections)} />
      <StoreBottomBar slug={slug} theme={theme} />
      <StoreFooter menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={contactReady} whatsapp={whatsapp} returnsDays={store.body?.options?.returnsDays ?? null} currency={(await storeOptions(slug)).currency} />
    </div>
  );
}
