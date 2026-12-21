"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { track } from "@/lib/analytics";
import type { IntegrationsSettings } from "@/lib/site-settings";

export function ChatWidget({
  chat,
  fallbackWhatsapp,
}: {
  chat: IntegrationsSettings["chat"];
  fallbackWhatsapp?: string;
}) {
  const pathname = usePathname() ?? "/";

  if (chat.provider === "none") return null;
  if (chat.hideOn.some((prefix) => prefix && pathname.startsWith(prefix))) return null;

  if (chat.provider === "tawkto" && chat.tawkPropertyId && chat.tawkWidgetId) {
    return (
      <Script id="tawkto-widget" strategy="lazyOnload">
        {`
          var Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();
          (function(){
            var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];
            s1.async=true;
            s1.src='https://embed.tawk.to/${chat.tawkPropertyId}/${chat.tawkWidgetId}';
            s1.charset='UTF-8';
            s1.setAttribute('crossorigin','*');
            s0.parentNode.insertBefore(s1,s0);
          })();
        `}
      </Script>
    );
  }

  if (chat.provider === "crisp" && chat.crispWebsiteId) {
    return (
      <Script id="crisp-widget" strategy="lazyOnload">
        {`
          window.$crisp=[];
          window.CRISP_WEBSITE_ID="${chat.crispWebsiteId}";
          (function(){
            var d=document;var s=d.createElement("script");
            s.src="https://client.crisp.chat/l.js";
            s.async=1;
            d.getElementsByTagName("head")[0].appendChild(s);
          })();
        `}
      </Script>
    );
  }

  const number = chat.whatsappNumber || fallbackWhatsapp;
  if (chat.provider === "whatsapp" && number) {
    const posClass = chat.position === "left" ? "left-4 sm:left-6" : "right-4 sm:right-6";
    const hasMobileBar = !pathname.startsWith("/checkout") && !pathname.startsWith("/pesanan");
    const bottomClass = hasMobileBar ? "bottom-22 lg:bottom-6" : "bottom-5";

    const handleClick = () => {
      track("chat_open", { props: { provider: "whatsapp" } });
      const url = typeof window !== "undefined" ? window.location.href : "https://serravia.id";
      const h1 = typeof document !== "undefined" ? document.querySelector("h1")?.textContent?.trim() : "";
      const productName = pathname.startsWith("/produk/") && h1 ? h1 : "koleksi Serravia";
      const template = chat.whatsappGreeting || "Halo Serravia, saya ingin bertanya tentang {produk} ({url}).";
      const message = template.replace(/\{produk\}/g, productName).replace(/\{url\}/g, url);
      window.open(`https://wa.me/${number}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    };

    return (
      <button
        type="button"
        onClick={handleClick}
        aria-label="Chat WhatsApp Serravia"
        className={`fixed ${posClass} ${bottomClass} z-30 flex size-13 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_8px_24px_rgba(0,0,0,0.2)] transition hover:scale-105`}
      >
        <svg viewBox="0 0 24 24" className="size-6 fill-current" aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2m5.79 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.14-.19-1.18-1.57-1.18-3s.75-2.13 1.01-2.42c.27-.29.58-.36.78-.36h.56c.18 0 .42-.07.66.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.3.38-.43.51-.14.14-.29.3-.12.59.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.41.29.15.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.15.48.22.55.34.07.12.07.7-.17 1.38Z" />
        </svg>
      </button>
    );
  }

  return null;
}
