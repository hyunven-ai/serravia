import type { Metadata } from "next";
import { Markdown } from "@/components/content/markdown";
import {
  RETURN_POLICY_SLUG,
  fillPlaceholders,
  getReturnPolicyPage,
  returnPolicyFacts,
  returnPolicyJsonLd,
} from "@/lib/storefront-pages";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://serravia.id";

export async function generateMetadata(): Promise<Metadata> {
  const { page, policy, contact } = await getReturnPolicyPage();
  const plain = (text: string) => fillPlaceholders(text, policy, contact, "plain");
  return {
    title: plain(page.seoTitle || page.title),
    description: plain(page.seoDescription || page.summary) || undefined,
    alternates: { canonical: `/${RETURN_POLICY_SLUG}` },
  };
}

export default async function KebijakanPengembalianPage() {
  const { page, policy, contact } = await getReturnPolicyPage();
  const updated = new Date(page.updatedAt).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "SERRAVIA",
    url: siteUrl,
    hasMerchantReturnPolicy: returnPolicyJsonLd(policy, `${siteUrl}/${RETURN_POLICY_SLUG}`),
  };

  return (
    <section className="mx-auto max-w-[760px] px-4 py-[clamp(48px,7vw,80px)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <h1 className="mb-4 font-serif text-[clamp(38px,5vw,56px)] leading-[1.05]">{fillPlaceholders(page.title, policy, contact, "plain")}</h1>
      {page.summary && <p className="mb-3 text-[17px] text-muted">{fillPlaceholders(page.summary, policy, contact, "plain")}</p>}
      <p className="mb-8 text-[13px] text-muted">
        Terakhir diperbarui <time dateTime={page.updatedAt}>{updated}</time>
      </p>
      <dl className="mb-10 divide-y divide-line rounded-2xl bg-card px-5 py-2">
        {returnPolicyFacts(policy).map((f) => (
          <div key={f.label} className="grid gap-1 py-3 sm:grid-cols-[180px_1fr] sm:gap-4">
            <dt className="text-sm text-muted">{f.label}</dt>
            <dd className="text-[15px] font-medium">{f.value}</dd>
          </div>
        ))}
      </dl>
      <Markdown source={fillPlaceholders(page.body, policy, contact, "markdown")} />
    </section>
  );
}
