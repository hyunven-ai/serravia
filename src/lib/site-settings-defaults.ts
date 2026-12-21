import { z } from "zod";

/** Tag cache pengaturan situs. /api/revalidate memanggil revalidateTag(SETTINGS_TAG). */
export const SETTINGS_TAG = "site-settings";

/** Path internal ("/..." tanpa "//") atau URL https:// */
export function isSafeHref(value: string): boolean {
  const v = value.trim();
  if (!v) return true;
  if (/^\/(?![/\\])/.test(v)) return true;
  try {
    const parsed = new URL(v);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const safeHrefSchema = z
  .string()
  .trim()
  .max(500)
  .refine(isSafeHref, "Tautan harus berupa path internal (/...) atau URL https://");

const safeImageSchema = z
  .string()
  .trim()
  .max(500)
  .refine(isSafeHref, "URL gambar harus berupa path internal (/...) atau URL https://");

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined));

export const brandingSchema = z
  .object({
    announcement: z
      .object({
        enabled: z.boolean().default(true),
        text: z.string().trim().max(120).default(""),
        href: safeHrefSchema.optional().transform((v) => (v && v.length > 0 ? v : undefined)),
      })
      .prefault({}),
    hero: z
      .object({
        eyebrow: z.string().trim().max(60).default(""),
        title: z.string().trim().max(90).default(""),
        subtitle: z.string().trim().max(220).default(""),
        primaryCta: z
          .object({
            label: z.string().trim().max(30).default(""),
            href: safeHrefSchema.default("/koleksi"),
          })
          .default({ label: "Belanja koleksi", href: "/koleksi" }),
        secondaryCta: z
          .object({
            label: z.string().trim().max(30).default(""),
            href: safeHrefSchema.default("/try-on"),
          })
          .optional(),
        imageUrl: safeImageSchema.default(""),
        imageAlt: z.string().trim().max(140).default(""),
        featuredProductSlug: optionalTrimmed(120),
      })
      .superRefine((h, ctx) => {
        if (h.imageUrl && !h.imageAlt) {
          ctx.addIssue({
            code: "custom",
            path: ["imageAlt"],
            message: "Alt text gambar hero wajib diisi bila gambar diisi",
          });
        }
      })
      .prefault({}),
    about: z
      .object({
        eyebrow: z.string().trim().max(60).default(""),
        title: z.string().trim().max(120).default(""),
        paragraphs: z.array(z.string().trim().max(500)).max(4).default([]),
        imageUrl: safeImageSchema.default(""),
        imageAlt: z.string().trim().max(140).default(""),
      })
      .superRefine((a, ctx) => {
        if (a.imageUrl && !a.imageAlt) {
          ctx.addIssue({
            code: "custom",
            path: ["imageAlt"],
            message: "Alt text gambar Tentang wajib diisi bila gambar diisi",
          });
        }
      })
      .prefault({}),
    footer: z
      .object({
        tagline: z.string().trim().max(160).default(""),
        legalLine: z.string().trim().max(200).default(""),
      })
      .prefault({}),
    contact: z
      .object({
        email: z
          .string()
          .trim()
          .max(120)
          .refine((v) => !v || z.email().safeParse(v).success, "Format email tidak valid")
          .optional()
          .transform((v) => (v && v.length > 0 ? v : undefined)),
        whatsapp: z
          .string()
          .trim()
          .max(20)
          .refine((v) => !v || /^628\d{7,14}$/.test(v), "Nomor WhatsApp harus diawali 628 (tanpa + atau spasi)")
          .optional()
          .transform((v) => (v && v.length > 0 ? v : undefined)),
        instagram: z
          .string()
          .trim()
          .max(60)
          .transform((v) => v.replace(/^@+/, ""))
          .optional()
          .transform((v) => (v && v.length > 0 ? v : undefined)),
        tiktok: z
          .string()
          .trim()
          .max(60)
          .transform((v) => v.replace(/^@+/, ""))
          .optional()
          .transform((v) => (v && v.length > 0 ? v : undefined)),
        address: optionalTrimmed(300),
      })
      .prefault({}),
  })
  .prefault({});

export const seoSchema = z
  .object({
    siteTitle: z.string().trim().max(60).default(""),
    titleTemplate: z
      .string()
      .trim()
      .max(80)
      .refine((v) => !v || v.includes("%s"), "Template judul harus mengandung %s")
      .default(""),
    description: z.string().trim().max(160).default(""),
    keywords: z.array(z.string().trim().max(40)).max(10).default([]),
    ogImageUrl: safeImageSchema.default(""),
    noindex: z.boolean().default(false),
  })
  .prefault({});

export const customScriptSchema = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1, "Nama script wajib diisi").max(60),
    enabled: z.boolean().default(true),
    placement: z.enum(["head", "body"]).default("body"),
    strategy: z.enum(["afterInteractive", "lazyOnload"]).default("lazyOnload"),
    src: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !v || v.startsWith("https://"), "URL script harus https://")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    inline: z
      .string()
      .max(10000)
      .refine((v) => !v || !/<\/script/i.test(v), "Kode inline tidak boleh mengandung tag </script>")
      .optional()
      .transform((v) => (v && v.trim().length > 0 ? v : undefined)),
    requiresConsent: z.boolean().default(true),
  })
  .superRefine((s, ctx) => {
    if (!s.src && !s.inline) {
      ctx.addIssue({
        code: "custom",
        path: ["src"],
        message: "Isi URL src atau kode inline JavaScript",
      });
    }
  });

export const integrationsSchema = z
  .object({
    ga4MeasurementId: z
      .string()
      .trim()
      .refine((v) => !v || /^G-[A-Z0-9]{6,12}$/.test(v), "Format GA4 ID harus G-XXXXXXX")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    gscVerification: z
      .string()
      .trim()
      .refine((v) => !v || /^[A-Za-z0-9_-]{10,100}$/.test(v), "Kode verifikasi Google tidak valid")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    clarityProjectId: z
      .string()
      .trim()
      .refine((v) => !v || /^[a-z0-9]{8,12}$/.test(v), "Clarity Project ID harus 8–12 huruf kecil/angka")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    metaPixelId: z
      .string()
      .trim()
      .refine((v) => !v || /^\d{10,20}$/.test(v), "Meta Pixel ID harus 10–20 digit angka")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    tiktokPixelId: z
      .string()
      .trim()
      .refine((v) => !v || /^[A-Z0-9]{15,25}$/.test(v), "TikTok Pixel ID harus 15–25 huruf kapital/angka")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    consentRequired: z.boolean().default(true),
    chat: z
      .object({
        provider: z.enum(["none", "whatsapp", "tawkto", "crisp"]).default("none"),
        whatsappNumber: z
          .string()
          .trim()
          .refine((v) => !v || /^628\d{7,14}$/.test(v), "Nomor WhatsApp harus diawali 628")
          .optional()
          .transform((v) => (v && v.length > 0 ? v : undefined)),
        whatsappGreeting: optionalTrimmed(200),
        tawkPropertyId: z
          .string()
          .trim()
          .refine((v) => !v || /^[a-f0-9]{24}$/.test(v), "Tawk.to Property ID harus 24 karakter hex")
          .optional()
          .transform((v) => (v && v.length > 0 ? v : undefined)),
        tawkWidgetId: z
          .string()
          .trim()
          .refine((v) => !v || /^[a-z0-9]{6,12}$/.test(v), "Tawk.to Widget ID tidak valid")
          .optional()
          .transform((v) => (v && v.length > 0 ? v : undefined)),
        crispWebsiteId: z
          .string()
          .trim()
          .refine((v) => !v || z.uuid().safeParse(v).success, "Crisp Website ID harus UUID valid")
          .optional()
          .transform((v) => (v && v.length > 0 ? v : undefined)),
        position: z.enum(["right", "left"]).default("right"),
        hideOn: z.array(z.string().trim().max(100)).max(20).default(["/checkout"]),
      })
      .prefault({}),
    customScripts: z.array(customScriptSchema).max(10).default([]),
  })
  .prefault({});

export type BrandingSettings = z.infer<typeof brandingSchema>;
export type SeoSettings = z.infer<typeof seoSchema>;
export type IntegrationsSettings = z.infer<typeof integrationsSchema>;
export type CustomScriptItem = z.infer<typeof customScriptSchema>;

export const navLinkSchema = z.object({
  label: z.string().trim().min(1, "Label tautan wajib diisi").max(30, "Label maksimal 30 karakter"),
  href: safeHrefSchema.refine((v) => v.length > 0, "Tautan wajib diisi"),
});

export const navigationSchema = z
  .object({
    bottomNav: z
      .object({
        slot3: z.enum(["lookbook", "wishlist", "try_on"]).default("lookbook"),
      })
      .prefault({}),
    menu: z
      .object({
        showCategoryGrid: z.boolean().default(true),
        showMaterials: z.boolean().default(true),
        links: z.array(navLinkSchema).max(6).default([]),
      })
      .prefault({}),
    headerDesktop: z.array(navLinkSchema).max(5).default([]),
  })
  .prefault({});

export type NavigationSettings = z.infer<typeof navigationSchema>;

/** Promo toko (kolom storefront_settings.promotions, migrasi 009). Sama dengan skema di Tokol. */
export const freeShippingSchema = z.object({
  enabled: z.boolean().default(false),
  minSubtotal: z.number().int().min(0).max(100_000_000).default(200_000),
  /** 0 = tanpa batas (ongkir ditanggung penuh). */
  maxSubsidy: z.number().int().min(0).max(10_000_000).default(50_000),
  excludedServices: z.array(z.string().trim().toLowerCase().max(40)).max(30).default([]),
  startsAt: z.string().nullish().transform((v) => v || null),
  endsAt: z.string().nullish().transform((v) => v || null),
});
export const promotionsSchema = z.object({ freeShipping: freeShippingSchema.prefault({}) });
export type PromotionsSettings = z.infer<typeof promotionsSchema>;

export interface SiteSettings {
  branding: BrandingSettings;
  seo: SeoSettings;
  integrations: IntegrationsSettings;
  navigation: NavigationSettings;
  promotions: PromotionsSettings;
}

export const DEFAULT_NAVIGATION: NavigationSettings = {
  bottomNav: { slot3: "lookbook" },
  menu: {
    showCategoryGrid: true,
    showMaterials: true,
    links: [
      { href: "/lookbook", label: "Lookbook Chapter 01" },
      { href: "/try-on", label: "AI Fitting Room" },
      { href: "/tentang", label: "Tentang Serravia" },
      { href: "/bantuan", label: "Bantuan & panduan ukuran" },
    ],
  },
  headerDesktop: [
    { href: "/koleksi", label: "Koleksi" },
    { href: "/try-on", label: "AI Fitting Room" },
    { href: "/lookbook", label: "Lookbook" },
    { href: "/tentang", label: "Tentang" },
  ],
};

export const DEFAULT_SETTINGS: SiteSettings = {
  branding: {
    announcement: {
      enabled: true,
      text: "Chapter 01 · Bayar dengan QRIS atau transfer bank · Cek ongkir ke seluruh Indonesia",
      href: undefined,
    },
    hero: {
      eyebrow: "Koleksi Perdana · Chapter 01",
      title: "Keanggunan dalam *siluet yang tenang.*",
      subtitle:
        "Busana kontemporer berpotongan abadi dari material alami pilihan. Coba langsung di badan Anda dengan AI Fitting Room sebelum membeli.",
      primaryCta: { label: "Belanja koleksi", href: "/koleksi" },
      secondaryCta: { label: "Coba dengan AI", href: "/try-on" },
      imageUrl: "/images/hero-editorial.webp",
      imageAlt: "Model mengenakan mantel trench linen Serravia",
      featuredProductSlug: undefined,
    },
    about: {
      eyebrow: "Tentang Serravia",
      title: "Busana yang tenang, dibuat untuk dipakai lama.",
      paragraphs: [
        "Serravia menghadirkan busana kontemporer dengan potongan abadi dan material alami pilihan seperti linen, sutra, dan kasmir.",
        "Setiap koleksi dirancang dalam jumlah terbatas, dengan perhatian pada detail jahitan dan kenyamanan di iklim tropis.",
      ],
      imageUrl: "/images/atelier-textile.webp",
      imageAlt: "Detail tekstur kain Serravia",
    },
    footer: {
      tagline: "Rumah mode kontemporer dengan siluet tenang dan material alami.",
      legalLine: "Dikelola oleh STEVEN FO · NIB 1912260024645",
    },
    contact: {
      email: "concierge@serravia.id",
      whatsapp: undefined,
      instagram: "serravia.id",
      tiktok: "serravia.id",
      address: undefined,
    },
  },
  seo: {
    siteTitle: "SERRAVIA — Busana kontemporer | serravia.id",
    titleTemplate: "%s | SERRAVIA",
    description:
      "Serravia: busana kontemporer berpotongan abadi dari material alami pilihan. Coba dengan AI Fitting Room sebelum membeli.",
    keywords: ["serravia", "busana kontemporer", "fashion indonesia", "quiet luxury"],
    ogImageUrl: "/brand/serravia-logo@2x.webp",
    noindex: false,
  },
  integrations: {
    ga4MeasurementId: undefined,
    gscVerification: undefined,
    clarityProjectId: undefined,
    metaPixelId: undefined,
    tiktokPixelId: undefined,
    consentRequired: true,
    chat: {
      provider: "none",
      whatsappNumber: undefined,
      whatsappGreeting: "Halo Serravia, saya ingin bertanya tentang {produk} ({url}).",
      tawkPropertyId: undefined,
      tawkWidgetId: undefined,
      crispWebsiteId: undefined,
      position: "right",
      hideOn: ["/checkout"],
    },
    customScripts: [],
  },
  navigation: DEFAULT_NAVIGATION,
  promotions: promotionsSchema.parse({}),
};

function strOr(val: string | undefined, fallback: string): string {
  return val && val.trim().length > 0 ? val : fallback;
}

export function mergeWithDefaults(raw: {
  branding?: unknown;
  seo?: unknown;
  integrations?: unknown;
  navigation?: unknown;
  promotions?: unknown;
}): SiteSettings {
  const pParsed = promotionsSchema.safeParse(raw.promotions ?? {});
  const bParsed = brandingSchema.safeParse(raw.branding ?? {});
  const sParsed = seoSchema.safeParse(raw.seo ?? {});
  const iParsed = integrationsSchema.safeParse(raw.integrations ?? {});
  const nParsed = navigationSchema.safeParse(raw.navigation ?? {});

  const b = bParsed.success ? bParsed.data : DEFAULT_SETTINGS.branding;
  const s = sParsed.success ? sParsed.data : DEFAULT_SETTINGS.seo;
  const i = iParsed.success ? iParsed.data : DEFAULT_SETTINGS.integrations;
  const n = nParsed.success ? nParsed.data : DEFAULT_SETTINGS.navigation;

  const d = DEFAULT_SETTINGS;

  return {
    branding: {
      announcement: {
        enabled: b.announcement?.enabled ?? d.branding.announcement.enabled,
        text: strOr(b.announcement?.text, d.branding.announcement.text),
        href: b.announcement?.href ?? d.branding.announcement.href,
      },
      hero: {
        eyebrow: strOr(b.hero?.eyebrow, d.branding.hero.eyebrow),
        title: strOr(b.hero?.title, d.branding.hero.title),
        subtitle: strOr(b.hero?.subtitle, d.branding.hero.subtitle),
        primaryCta: {
          label: strOr(b.hero?.primaryCta?.label, d.branding.hero.primaryCta.label),
          href: strOr(b.hero?.primaryCta?.href, d.branding.hero.primaryCta.href),
        },
        secondaryCta:
          b.hero?.secondaryCta && b.hero.secondaryCta.label
            ? {
                label: b.hero.secondaryCta.label,
                href: strOr(b.hero.secondaryCta.href, d.branding.hero.secondaryCta?.href ?? "/try-on"),
              }
            : d.branding.hero.secondaryCta,
        imageUrl: strOr(b.hero?.imageUrl, d.branding.hero.imageUrl),
        imageAlt: strOr(b.hero?.imageAlt, d.branding.hero.imageAlt),
        featuredProductSlug: b.hero?.featuredProductSlug ?? d.branding.hero.featuredProductSlug,
      },
      about: {
        eyebrow: strOr(b.about?.eyebrow, d.branding.about.eyebrow),
        title: strOr(b.about?.title, d.branding.about.title),
        paragraphs:
          b.about?.paragraphs && b.about.paragraphs.filter((p) => p.trim().length > 0).length > 0
            ? b.about.paragraphs.filter((p) => p.trim().length > 0)
            : d.branding.about.paragraphs,
        imageUrl: strOr(b.about?.imageUrl, d.branding.about.imageUrl),
        imageAlt: strOr(b.about?.imageAlt, d.branding.about.imageAlt),
      },
      footer: {
        tagline: strOr(b.footer?.tagline, d.branding.footer.tagline),
        legalLine: strOr(b.footer?.legalLine, d.branding.footer.legalLine),
      },
      contact: {
        email: b.contact?.email ?? d.branding.contact.email,
        whatsapp: b.contact?.whatsapp ?? d.branding.contact.whatsapp,
        instagram: b.contact?.instagram ?? d.branding.contact.instagram,
        tiktok: b.contact?.tiktok ?? d.branding.contact.tiktok,
        address: b.contact?.address ?? d.branding.contact.address,
      },
    },
    seo: {
      siteTitle: strOr(s.siteTitle, d.seo.siteTitle),
      titleTemplate: strOr(s.titleTemplate, d.seo.titleTemplate),
      description: strOr(s.description, d.seo.description),
      keywords: s.keywords && s.keywords.length > 0 ? s.keywords : d.seo.keywords,
      ogImageUrl: strOr(s.ogImageUrl, d.seo.ogImageUrl),
      noindex: s.noindex ?? d.seo.noindex,
    },
    integrations: {
      ga4MeasurementId: i.ga4MeasurementId,
      gscVerification: i.gscVerification,
      clarityProjectId: i.clarityProjectId,
      metaPixelId: i.metaPixelId,
      tiktokPixelId: i.tiktokPixelId,
      consentRequired: i.consentRequired ?? d.integrations.consentRequired,
      chat: {
        provider: i.chat?.provider ?? d.integrations.chat.provider,
        whatsappNumber: i.chat?.whatsappNumber,
        whatsappGreeting: strOr(i.chat?.whatsappGreeting, d.integrations.chat.whatsappGreeting ?? ""),
        tawkPropertyId: i.chat?.tawkPropertyId,
        tawkWidgetId: i.chat?.tawkWidgetId,
        crispWebsiteId: i.chat?.crispWebsiteId,
        position: i.chat?.position ?? d.integrations.chat.position,
        hideOn: i.chat?.hideOn ?? d.integrations.chat.hideOn,
      },
      customScripts: i.customScripts ?? [],
    },
    navigation: {
      bottomNav: {
        slot3: n.bottomNav?.slot3 ?? d.navigation.bottomNav.slot3,
      },
      menu: {
        showCategoryGrid: n.menu?.showCategoryGrid ?? d.navigation.menu.showCategoryGrid,
        showMaterials: n.menu?.showMaterials ?? d.navigation.menu.showMaterials,
        links: n.menu?.links && n.menu.links.length > 0 ? n.menu.links : d.navigation.menu.links,
      },
      headerDesktop:
        n.headerDesktop && n.headerDesktop.length > 0 ? n.headerDesktop : d.navigation.headerDesktop,
    },
    promotions: pParsed.success ? pParsed.data : d.promotions,
  };
}
