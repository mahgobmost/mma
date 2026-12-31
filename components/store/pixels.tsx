// The merchant's own ad pixels, and nothing else.
//
// A pixel is a third-party script running on a page where a customer types a phone number, so the rule
// here is narrow: four known providers, and an id that already passed the provider's own shape check on
// the server. Nothing the merchant typed reaches this component raw, and nothing is injected twice.
//
// Google arrives two ways and both are here: a GA4 measurement id (`G-…`) loads gtag.js and configures it,
// and a tag manager container (`GTM-…`) loads the container, which then loads whatever the merchant put
// inside it. A shop with neither measures nothing — which the settings screen says out loud instead of
// leaving her to wonder.
import Script from "next/script";
import type { Pixels } from "../../lib/store/pixels";

export function StorePixels({ pixels }: { pixels: Pixels }) {
  if (!pixels.meta && !pixels.tiktok && !pixels.gtag && !pixels.gtm) return null;
  return (
    <>
      {pixels.meta ? (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixels.meta}');fbq('track','PageView');var q=window.__mmaPixelQueue||[];window.__mmaPixelQueue=[];for(var i=0;i<q.length;i++){try{fbq.apply(null,q[i])}catch(e){}}`}
        </Script>
      ) : null}
      {pixels.tiktok ? (
        <Script id="tiktok-pixel" strategy="afterInteractive" src={`https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${pixels.tiktok}&lib=ttq`} />
      ) : null}
      {pixels.tiktok ? (
        <Script id="tiktok-flush" strategy="afterInteractive">
          {`(function(){var t=window.ttq;var q=window.__mmaTtqQueue||[];window.__mmaTtqQueue=[];if(!t||!t.track)return;for(var i=0;i<q.length;i++){try{t.track(q[i][0],q[i][1])}catch(e){}}})();`}
        </Script>
      ) : null}
      {pixels.gtag ? (
        <Script id="gtag-src" strategy="afterInteractive" src={`https://www.googletagmanager.com/gtag/js?id=${pixels.gtag}`} />
      ) : null}
      {pixels.gtag ? (
        <Script id="gtag-init" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){window.dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${pixels.gtag}');`}
        </Script>
      ) : null}
      {pixels.gtm ? (
        <Script id="gtm-src" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${pixels.gtm}');`}
        </Script>
      ) : null}
      {pixels.gtm ? (
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${pixels.gtm}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
            title="حاوية جوجل تاج مانجر"
          />
        </noscript>
      ) : null}
    </>
  );
}
