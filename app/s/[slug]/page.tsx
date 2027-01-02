// A store's front page: the hero, then the products it actually holds.
//
// The frame (header, navigation, footer) is shared with the product page so the two cannot drift
// apart. Nothing here invents a product, a price or a picture: a row without a price says so, and a
// store with no products says that instead of showing an empty grid.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StoreNotFound } from "../../../components/store/not-found";
import { StoreFooter, StoreHeader } from "../../../components/store/shell";
import { shownPrice } from "../../../lib/store/money";
import { allFree, storeFaqs } from "../../../lib/store/sections";
import { publicReader } from "../../../lib/landing/public-reader";
import { displayFor, storeOptions, storePixels } from "../pixels";
import { StorePixels } from "../../../components/store/pixels";
import { StoreIntro } from "../../../components/store/intro";
import { OfferPopupCard } from "../../../components/store/offer-popup";
import { popupHasOffer, storePopup } from "../../../lib/store/offer-popup";
import { collectionsFor } from "../collections";
import { storeMeta, storeDescription, storeShare } from "../metadata";
import { storePath } from "../../../lib/store/slice";
import { parseHeroImageUrl } from "../../../lib/store/store-options";
import { resolveTheme } from "../../../lib/theme/tokens";
import { storeMotion, storePage } from "../../../lib/store/page";
import { enrichCopies } from "../../../lib/store/image-copies";
import { storeCopy } from "../../../lib/store/copy";
import { introImagesFor, readIntro } from "../../../lib/store/intro";
import { StoreHero } from "../../../components/store/hero";
import { HeroSlider } from "../../../components/store/hero-slider";
import { readBanners } from "../../../lib/store/banners";
import { jsonLdScript, storeLdJson } from "../../../lib/store/structured-data";
import { StoreSections } from "../../../components/store/sections";
import { readSections } from "../../../lib/store/page-sections";
import { StoreMarquee } from "../../../components/store/marquee";
import { OfferCards } from "../../../components/store/offer-cards";
import { CategoryCircles } from "../../../components/store/category-circles";
import { DeptBar } from "../../../components/store/dept-bar";
import { DealOfDay } from "../../../components/store/deal-of-day";
// الدالة من موديول مش كلاينت: السيرفر بيناديها وقت الرندر.
import { bestDeal } from "../../../components/store/deal-of-day-data";
import { StoreBottomBar } from "../../../components/store/bottom-bar";
import { Shelf } from "../../../components/store/shelf";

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

type ProductRow = { id: string; name: string; price: number | null; sale_price?: number | null; displayed_price?: number | null; currency: string | null; image_url: string | null; /** نسخة 800px لو الرفع خزّنها. العمود لسه مش موجود في القاعدة، فالقراية الواسعة بتفشل وترجع للبسيطة. */ image_800_url?: string | null; image_390_url?: string | null; created_at?: string | null; collection?: string | null };

// المسار العام مابيقراش `searchParams` خالص: قراية أي باراميتر بتحوّل الصفحة dynamic، والزائر مش
// محتاج ديناميكية عشان يشوف المتجر. المعاينة بثيم تاني على `/s/<slug>/preview?theme=` (`./preview/page`).
export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <StoreView slug={slug} themeOverride={null} />;
}

export async function StoreView({ slug, themeOverride }: { slug: string; themeOverride: string | null }) {
  // A look can be tried without publishing it: `/s/<slug>/preview?theme=impact` renders this store in
  // that theme and writes nothing. A merchant comparing five looks should not have to publish each one
  // to see it, and an unlisted theme name falls back to the page's own rather than to a blank page.
  const preview = themeOverride;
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
    // القراية الأساسية بلا النسختين: العمود اللي لسه ماطلعش بيسقّط القراية كلها، والقايمة مش شرط تقع
    // عشان صورة. (`stock` و`deleted_at` نفس الحكاية — الواسعة الأول والبسيطة بتحمل المتجر.)
    const wide = await readProducts(`${COLUMNS},stock,deleted_at`);
    const base = wide.error ? await readProducts(COLUMNS) : wide;
    // والنسختين في قراية تانية. **العيب المقيس:** الرف في الرئيسية كان بينزّل الأصل (1600) في كارت
    // 390، لأن القراية الواسعة كانت بتجيب العمودين ومعاها `deleted_at` — وأي عمود ناقص كان بيرجّعنا
    // لقراية بلا النسختين في السكوت. الإثراء ده بيمنع السقوط ده، وبيعدّ الناقص بدل ما يخفيه.
    const withCopies = await enrichCopies(sb, ((base.data ?? []) as unknown) as Array<{ id: string }>);
    // العدد بيرجع مع القايمة عشان يتعلّم على الصفحة: «كام صف مالوش نسخة» معلومة بتتقاس، مش إحساس.
    return { ...base, data: withCopies.rows, copiesMissing: withCopies.missing };
  };
  // Six reads, one wait. The page used to sit through them one after the other — currency, then the
  // shelf, then the groups, then the motion settings, then the pixels — and every
  // one of those round trips happened before the first byte of HTML, which is before the browser can
  // even ask for the hero picture. Nothing below depends on another's answer, so they all start now.
  // عملة المتجر من نفس المكان اللي `/settings` بيكتب فيه. المنتج بيحمل عملته هو كبديل، والجنيه آخر
  // واحد. الرمز للعرض بس — الأرقام ماتتحولش بسعر صرف.
  // عملة العرض وقايمة العملات اللي التاجر سعّرها: قراية واحدة، والسعر بيتحوّل في `egp()`.
  const [pricing, products, groups, motion, pixels, options] = await Promise.all([
    displayFor(store.body?.options),
    readCatalogue(),
    collectionsFor(store.workspace_id),
    storeMotion(slug),
    storePixels(slug),
    storeOptions(slug),
  ]);
  const shopMoney = pricing.money;
  const shopCurrencies = pricing.choices;
  const copiesMissing = (products as { copiesMissing?: number }).copiesMissing ?? 0;
  const rows = ((products.data ?? []) as unknown as Array<ProductRow & { deleted_at?: string | null }>).filter(
    (row) => !row.deleted_at,
  );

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
  // صورة الفتحة اللي التاجر كتبها في الإعدادات. فاضية = أول صورة منتج، زي ما كان.
  const heroPhoto = parseHeroImageUrl((store.body?.options as Record<string, unknown> | undefined)?.["heroImageUrl"]);
  // إعدادات الإنترو من نفس اللوحة: ستايل · عدد صور · مصدرها · اللوجو · لون الخلفية.
  const storeIntro = readIntro(storedOverrides as Parameters<typeof readIntro>[0]);

  // المجموعات والحركة اتقراوا فوق مع باقي القرايات — قراية واحدة للاتنين.
  const offerPopup = storePopup(storedOverrides as Parameters<typeof storePopup>[0]);
  // آخر لحظة لصفقة اليوم، لو التاجر كتبها (`options.dealEndsAt`). مفيش تاريخ = مفيش عدّاد، والعرض
  // بيفضل معروض بسعر. متكتبش تاريخ من عندنا: «بينتهي خلال ١٧ ثانية» بتتجدّد وعد مش ملزم بيه.
  const homeOptions = store.body?.options as unknown as Record<string, unknown> | undefined;
  const dealEndsRaw = homeOptions?.["dealEndsAt"];
  const dealEndsAt = typeof dealEndsRaw === "string" && Number.isFinite(Date.parse(dealEndsRaw)) ? dealEndsRaw : null;
  // «شوف الكل» بيروح للكتالوج الكامل. كان بيرجّع للرئيسية لما مفيش مجموعة — يعني زرار بيقول «شوف
  // الكل» ومش بيعرض كل حاجة. الصفحة نفسها بتحمل المجموعات كفلتر.
  const viewAllHref = storePath(slug, "products");

  // البانر التحريري (options.editorial) خرج من الرئيسية: الرئيسية بقت الخمسة عشر بلوك بتوع المرجع
  // ومفيش فيهم بانر تحريري. الكود اللي بيبنيه اتشال بدل ما يفضل مبني ومش مرسوم، وكلمة التاجر لسه
  // في داتا المتجر وبترسم في الأقسام المرتّبة.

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
  // صف لكل مجموعة، بحد أقصى 6 زي المرجع. المجموعة اللي مفيهاش منتجات مش بتترسم.
  const collectionRows = groups
    .map((name) => ({ name, items: rows.filter((row) => (row.collection ?? "").trim() === name) }))
    .filter((group) => group.items.length > 0)
    .slice(0, 6);
  const banners = readBanners(store.body?.options);
  const sectionInput = { slug, productCount: rows.length, shipping, offer };
  const faqs = storeFaqs(sectionInput);

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = store.hasContact;

  return (
    <div className="st-page" data-store={slug} dir="rtl" lang="ar" style={{ ...resolved.vars, background: resolved.theme.paper, color: resolved.theme.ink, fontFamily: resolved.theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" } as unknown as React.CSSProperties}>
      {/* اللي محركات البحث بتقراه عن المتجر: اسمه، عنوانه، صورته، رقمه، والمحافظات اللي بيوصل لها.
          كل حقل من داتا المتجر نفسها؛ اللي مش موجود بيتشال بدل ما يتكتب فاضي. `Store` بس هنا —
          `Product`/`Offer` بتاعة صفحة المنتج وصاحبها بيكتبها، والخلط بينهم بيخلّي جوجل يقرا الصفحة
          كمنتج وهي مش منتج. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdScript(
            storeLdJson({
              brand,
              slug,
              description: storeDescription({ brand, headline: heroWritten.headline }, null),
              images: [heroPhoto, banners[0]?.image ?? null, rows[0]?.image_url ?? null],
              telephone: store.body?.options?.contact?.phone ?? whatsapp ?? null,
              currency: rows[0]?.currency ?? null,
              areas: Object.keys(shipping ?? {}),
            }),
          ),
        }}
      />
      {/* The shop's name as the page's one h1. The wordmark in the header is a picture of a name, so a
          visitor on a screen reader started the page with no heading at all. */}
      {/* The reference's own vertical rhythm, in one place: an announcement bar, a header, a 432px
          hero, a 47px marquee, a 744px offers block, a 238px departments row, 598px per collection row,
          a 536px questions block. Applied as a minimum and only above 1024px — a phone measures itself
          by its content, and a reserved height there is empty space with nothing in it. */}
      <style>{`
        @media (min-width:1024px){
          .st-offers{min-height:744px}
          .st-cats{min-height:238px}
          .st-shelf{min-height:598px}
          .st-faq{min-height:536px}
        }
      `}</style>
      <h1 style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 }}>{brand}</h1>
      <StoreHeader menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={groups} collectionTiles={groupTiles.map((tile) => ({ name: tile.name, image: tile.image }))} whatsapp={whatsapp} returnsDays={store.body?.options?.returnsDays ?? null} announce={copy.announce} currencies={shopCurrencies} currency={shopMoney} />
      <StorePixels pixels={pixels} />
      {/* الإنترو: صور المتجر اللي الهوم هيعرضها بعد لحظة، بتتحرك أول ما الصفحة تفتح. مرة واحدة في
          الجلسة، وبتتخطى بأي دوس، وبتقف خالص لو المستخدم طالب حركة أقل. */}
      {/* بوب-أب الخصم: بيظهر بعد أول رسم، مرة في الجلسة، وبس لو فيه كود. */}
      {popupHasOffer(offerPopup) ? (
        <OfferPopupCard slug={slug} popup={offerPopup} theme={theme} currency={shopMoney} />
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
          products={heroPhoto ? rows.map((row, at) => (at === 0 ? { ...row, image_url: heroPhoto, image_800_url: null } : row)) : rows}
          line={heroLine}
          fromPrice={fromPrice}
          currency={shopMoney}
          cta={copy.heroCta}
        />
      )}
      {/* شريط الأقسام الملوّن تحت الهيدر — على الموبايل بيبقى شرائح بتنسحب. */}
      <DeptBar slug={slug} depts={groupTiles.map((tile) => ({ name: tile.name, count: tile.count }))} theme={theme} />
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
      {/* صفقة اليوم: أكبر خصم حقيقي عند المتجر، وعدّاد بس لما التاجر كتب آخر لحظة للعرض. */}
      <DealOfDay deal={bestDeal(rows)} slug={slug} theme={theme} currency={shopMoney} endsAt={dealEndsAt} />
      {/* أربع كروت عروض، وكروت أقسام دايرية: اللي المرجع بيبدأ بيهم قبل صفوف المنتجات. */}
      <OfferCards products={rows} slug={slug} currency={shopMoney} />
      <CategoryCircles tiles={groupTiles} slug={slug} />
      {/* `data-copies-missing`: كام صف في الرف مالوش نسخة ٣٩٠/٨٠٠. صفر = كل الكروت بتنزّل نسختها،
          ورقم أكبر = الرف بينزّل الأصل — والقياس الحي بيقرا الرقم ده بدل ما يخمّن من غياب `srcset`. */}
      <main data-copies-missing={String(copiesMissing)} style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        {/* The shopper never reads an error. A failed read and an empty shelf look the same from the
            outside — the shop is not showing its products yet — and a shopper who sees
            «Could not load the products» learns only that the site is broken. The retry above already
            covers the one failure that is transient; anything left is a state, not a message. */}
        {!rows.length ? (
          <p style={{ marginTop: 24, fontSize: 14, color: theme.muted }}>المتجر بيجهّز نفسه — المنتجات هتظهر هنا بعد شوية.</p>
        ) : null}

        {/* The reference's home is fifteen blocks, and these are rows seven to twelve: one row per
            collection the shop actually holds, a horizontal row of four at a time. No «new arrivals»,
            no «best sellers», no «the whole shelf» — three shelves of the same products under three
            titles is three chances to look like a shop that padded its page. */}
        {collectionRows.length ? (
          collectionRows.map((group, at) => (
            <Shelf
              key={group.name}
              // زرار الهيرو بيقول `#products`، فلازم يكون فيه عنصر بالـid ده: أول صف هو اللي بياخده.
              // من غير كده الزرار الرئيسي في أول شاشة بيحط `#products` في العنوان ومابيعملش حاجة.
              id={at === 0 ? "products" : undefined}
              currency={shopMoney}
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
          // A shop that never grouped its products still has products. One row, under the shop's own
          // word for them — an empty home page would be a worse answer than a plain shelf.
          <Shelf currency={shopMoney} id="products" title="منتجات المتجر" items={rows} slug={slug} theme={theme} snap viewAllHref={viewAllHref} viewAllLabel="شوف الكل" />
        )}
      </main>
      {/* The reference's last two content blocks are a questions section with a WhatsApp card beside
          it, then a videos block. The questions come from the shop's own numbers; the WhatsApp card
          only exists when the merchant published a number; the videos block needs videos, and this shop
          has none — so it draws nothing rather than a heading over empty frames. */}
      <StoreSections theme={theme} features={[]} faqs={faqs} offer={offer} whatsapp={whatsapp} sections={readSections(store.body.sections)} />
      <StoreBottomBar slug={slug} />
      <StoreFooter menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={contactReady} whatsapp={whatsapp} returnsDays={store.body?.options?.returnsDays ?? null} currency={shopMoney} />
    </div>
  );
}
