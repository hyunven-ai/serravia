"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { getConsent } from "@/lib/analytics";
import type { IntegrationsSettings } from "@/lib/site-settings";

function subscribeConsent(callback: () => void) {
  window.addEventListener("serravia:consent", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("serravia:consent", callback);
    window.removeEventListener("storage", callback);
  };
}

export function ThirdPartyScripts({ integrations }: { integrations: IntegrationsSettings }) {
  const pathname = usePathname() ?? "/";
  const consent = useSyncExternalStore(
    subscribeConsent,
    () => getConsent(),
    () => null,
  );

  const dnt = typeof navigator !== "undefined" && navigator.doNotTrack === "1";
  const allowConsented = !dnt && (!integrations.consentRequired || consent === "granted");

  const isSensitivePage = pathname.startsWith("/checkout") || pathname.startsWith("/pesanan");

  // Update GA4 Consent Mode v2 saat pengunjung memberi persetujuan
  useEffect(() => {
    if (!integrations.ga4MeasurementId || typeof window === "undefined" || typeof window.gtag !== "function") {
      return;
    }
    if (allowConsented) {
      window.gtag("consent", "update", {
        analytics_storage: "granted",
        ad_storage: "granted",
        ad_user_data: "granted",
        ad_personalization: "granted",
      });
    }
  }, [allowConsented, integrations.ga4MeasurementId]);

  const { ga4MeasurementId, clarityProjectId, metaPixelId, tiktokPixelId, customScripts } = integrations;

  return (
    <>
      {/* Google Analytics 4 */}
      {ga4MeasurementId && allowConsented && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${ga4MeasurementId}`}
            strategy="afterInteractive"
          />
          <Script id="ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              window.gtag = gtag;
              gtag('consent', 'default', {
                analytics_storage: 'granted',
                ad_storage: 'granted',
                ad_user_data: 'granted',
                ad_personalization: 'granted'
              });
              gtag('js', new Date());
              gtag('config', '${ga4MeasurementId}', { send_page_view: true });
            `}
          </Script>
        </>
      )}

      {/* Microsoft Clarity (tidak dimuat di /checkout dan /pesanan/*) */}
      {clarityProjectId && allowConsented && !isSensitivePage && (
        <Script id="ms-clarity" strategy="lazyOnload">
          {`
            (function(c,l,a,r,i,t,y){
              c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
              t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
              y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
            })(window, document, "clarity", "script", "${clarityProjectId}");
          `}
        </Script>
      )}

      {/* Meta Pixel */}
      {metaPixelId && allowConsented && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${metaPixelId}');
            fbq('track', 'PageView');
          `}
        </Script>
      )}

      {/* TikTok Pixel */}
      {tiktokPixelId && allowConsented && (
        <Script id="tiktok-pixel" strategy="afterInteractive">
          {`
            !function (w, d, t) {
              w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=i,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript",o.async=!0,o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};
              ttq.load('${tiktokPixelId}');
              ttq.page();
            }(window, document, 'ttq');
          `}
        </Script>
      )}

      {/* Custom Scripts (tidak dimuat di /checkout dan /pesanan/*) */}
      {!isSensitivePage &&
        customScripts
          .filter((s) => s.enabled && (!s.requiresConsent || allowConsented))
          .map((s) =>
            s.src ? (
              <Script key={s.id} id={`custom-${s.id}`} src={s.src} strategy={s.strategy} />
            ) : s.inline ? (
              <Script
                key={s.id}
                id={`custom-${s.id}`}
                strategy={s.strategy}
                dangerouslySetInnerHTML={{ __html: s.inline }}
              />
            ) : null,
          )}
    </>
  );
}
