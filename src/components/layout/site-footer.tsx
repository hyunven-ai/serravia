import Image from "next/image";
import Link from "next/link";
import { DEFAULT_SETTINGS, type BrandingSettings } from "@/lib/site-settings";

export function SiteFooter({
  footer = DEFAULT_SETTINGS.branding.footer,
  contact = DEFAULT_SETTINGS.branding.contact,
}: {
  footer?: BrandingSettings["footer"];
  contact?: BrandingSettings["contact"];
}) {
  const followLinks: [string, string][] = [];
  if (contact.instagram) followLinks.push([`https://instagram.com/${contact.instagram}`, "Instagram"]);
  if (contact.tiktok) followLinks.push([`https://tiktok.com/@${contact.tiktok}`, "TikTok"]);
  if (contact.email) followLinks.push([`mailto:${contact.email}`, contact.email]);

  return (
    <footer className="mt-10 bg-ink pb-8 pt-18 text-[#B9B1A6]">
      <div className="mx-auto max-w-[1320px] px-[clamp(16px,4vw,48px)]">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.3fr_repeat(3,1fr)]">
          <div>
            <Image src="/brand/serravia-logo-light.webp" alt="SERRAVIA" width={120} height={119} className="mb-4 h-[120px] w-auto" />
            <p className="max-w-[22em] text-sm">{footer.tagline}</p>
            {contact.address && <p className="mt-3 max-w-[24em] text-xs text-[#9A9288]">{contact.address}</p>}
          </div>
          <FooterCol title="Belanja" links={[["/koleksi", "Koleksi"], ["/lookbook", "Lookbook"], ["/try-on", "AI Fitting Room"]]} />
          <FooterCol title="Bantuan" links={[["/bantuan#ukuran", "Panduan ukuran"], ["/bantuan#pengiriman", "Pengiriman"], ["/kebijakan-pengembalian", "Pengembalian & penukaran"]]} />
          {followLinks.length > 0 && <FooterCol title="Ikuti" links={followLinks} />}
        </div>
        <div className="mt-12 flex flex-wrap justify-between gap-3 border-t border-white/10 pt-5 text-[13px]">
          <span>© 2026 SERRAVIA</span>
          <span>
            <Link href="/kebijakan-privasi" className="hover:text-ivory">Kebijakan privasi</Link> ·{" "}
            <Link href="/kebijakan-pengembalian" className="hover:text-ivory">Kebijakan pengembalian</Link> ·{" "}
            <Link href="/syarat" className="hover:text-ivory">Syarat</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="mb-3.5 text-sm font-medium text-ivory">{title}</h3>
      {links.map(([href, label]) => (
        <Link key={href} href={href} className="block py-1 text-sm hover:text-ivory">
          {label}
        </Link>
      ))}
    </div>
  );
}
