import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/components/cart/cart-context";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteHeaderServer } from "@/components/layout/site-header-server";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteFooterServer } from "@/components/layout/site-footer-server";
import { MobileBottomNavServer } from "@/components/layout/mobile-bottom-nav-server";
import { ThirdPartyServer } from "@/components/integrations/third-party-server";
import { ChatWidgetServer } from "@/components/integrations/chat-widget-server";
import { PageViewTracker } from "@/components/integrations/page-view-tracker";
import { getSiteSettings } from "@/lib/site-settings";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
});
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-jakarta",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://serravia.id";

export async function generateMetadata(): Promise<Metadata> {
  const { seo, integrations } = await getSiteSettings();
  return {
    metadataBase: new URL(siteUrl),
    title: { default: seo.siteTitle, template: seo.titleTemplate },
    description: seo.description,
    keywords: seo.keywords,
    alternates: { canonical: "/" },
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "48x48" },
        { url: "/brand/favicon-48.png", sizes: "48x48", type: "image/png" },
        { url: "/brand/favicon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    },
    openGraph: {
      type: "website",
      siteName: "SERRAVIA",
      locale: "id_ID",
      images: [{ url: seo.ogImageUrl }],
    },
    twitter: {
      card: "summary_large_image",
      images: [seo.ogImageUrl],
    },
    ...(integrations.gscVerification
      ? { verification: { google: integrations.gscVerification } }
      : {}),
    robots: {
      index: !seo.noindex,
      follow: !seo.noindex,
    },
  };
}

export const viewport: Viewport = { themeColor: "#F7F5F0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${cormorant.variable} ${jakarta.variable}`}>
      <body className="min-h-dvh antialiased">
        <CartProvider>
          <Suspense fallback={<SiteHeader />}>
            <SiteHeaderServer />
          </Suspense>
          <main className="pb-20 lg:pb-0">{children}</main>
          <Suspense fallback={<SiteFooter />}>
            <SiteFooterServer />
          </Suspense>
          <CartDrawer />
          <Suspense fallback={null}>
            <MobileBottomNavServer />
          </Suspense>
        </CartProvider>
        <Suspense fallback={null}>
          <PageViewTracker />
          <ThirdPartyServer />
          <ChatWidgetServer />
        </Suspense>
      </body>
    </html>
  );
}
