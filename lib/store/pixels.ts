// The shape of a merchant's ad pixels and the two ids a page may load.
//
// Plain data and two patterns: nothing here reads a database, so both the server pages and the
// component that injects the script can share it without dragging the service-key reader into the
// browser bundle.
export type Pixels = { meta?: string; tiktok?: string; gtag?: string; gtm?: string };

const META = /^\d{15,16}$/;
const TIKTOK = /^[A-Z0-9]{20}$/;
// Google's two ids. A measurement id starts `G-` and a tag manager container starts `GTM-`; the rest is
// upper-case letters and digits. A merchant pasting a GA4 property number instead of the id is told,
// rather than quietly measuring nothing.
const GTAG = /^G-[A-Z0-9]{6,10}$/;
const GTM = /^GTM-[A-Z0-9]{5,8}$/;

export function isValidMetaPixel(value: string): boolean {
  return META.test(value.trim());
}

export function isValidTikTokPixel(value: string): boolean {
  return TIKTOK.test(value.trim());
}

export function isValidGtag(value: string): boolean {
  return GTAG.test(value.trim().toUpperCase());
}

export function isValidGtm(value: string): boolean {
  return GTM.test(value.trim().toUpperCase());
}

/** The ids that survive validation; an id that does not match its provider is dropped, not guessed. */
export function cleanPixels(raw: Pixels | null | undefined): Pixels {
  const meta = typeof raw?.meta === "string" && isValidMetaPixel(raw.meta) ? raw.meta.trim() : "";
  const tiktok = typeof raw?.tiktok === "string" && isValidTikTokPixel(raw.tiktok) ? raw.tiktok.trim() : "";
  const gtag = typeof raw?.gtag === "string" && isValidGtag(raw.gtag) ? raw.gtag.trim().toUpperCase() : "";
  const gtm = typeof raw?.gtm === "string" && isValidGtm(raw.gtm) ? raw.gtm.trim().toUpperCase() : "";
  return { meta: meta || undefined, tiktok: tiktok || undefined, gtag: gtag || undefined, gtm: gtm || undefined };
}

/**
 * The pixel scripts a page may need, as the HTML a stored page can carry.
 *
 * A storefront page is built on every request, so `StorePixels` can render the ids the merchant saved a
 * minute ago. A landing page (`/l/<id>`) is HTML that was stored at publish time, and it carries whatever
 * the builder had then — which was `options.metaPixelId`, a field the store settings never write. So a
 * merchant who set her pixel in the store's settings reported nothing from the pages her ads point at.
 *
 * The ids are re-injected here, at request time, and only the ones the page does not already load: a page
 * published with its own pixel keeps it and is not counted twice.
 */
export function pixelScripts(pixels: Pixels | null | undefined, html: string): string {
  const clean = cleanPixels(pixels);
  const out: string[] = [];
  if (clean.meta && !html.includes(`fbq('init','${clean.meta}')`)) {
    out.push(
      `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${clean.meta}');fbq('track','PageView');</script>`,
    );
  }
  if (clean.tiktok && !html.includes(`ttq.load('${clean.tiktok}')`)) {
    out.push(
      `<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var n="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=n;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]={};var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=n+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${clean.tiktok}');ttq.page()}(window,document,'ttq');</script>`,
    );
  }
  if (clean.gtag && !html.includes(`gtag/js?id=${clean.gtag}`)) {
    out.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${clean.gtag}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${clean.gtag}');</script>`);
  }
  if (clean.gtm && !html.includes(`GTM-${clean.gtm.replace(/^GTM-/, "")}`)) {
    const id = clean.gtm;
    out.push(`<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${id}');</script>`);
  }
  if (out.length === 0) return html;
  // Into the head when the page has one, before the body otherwise: a pixel that loads after the shopper
  // has already scrolled reports a view of nothing.
  if (html.includes("</head>")) return html.replace("</head>", `${out.join("")}</head>`);
  return out.join("") + html;
}
