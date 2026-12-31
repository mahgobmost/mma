// The merchant's own ad pixels, and nothing else.
//
// A pixel is a third-party script running on a page where a customer types a phone number, so the rule
// here is narrow: two known providers, and an id that already passed the provider's own shape check on
// the server. Nothing the merchant typed reaches this component raw, and nothing is injected twice.
import Script from "next/script";
import type { Pixels } from "../../lib/store/pixels";

export function StorePixels({ pixels }: { pixels: Pixels }) {
  if (!pixels.meta && !pixels.tiktok) return null;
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
    </>
  );
}
