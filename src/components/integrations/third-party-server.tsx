import { getSiteSettings } from "@/lib/site-settings";
import { ConsentBanner } from "./consent-banner";
import { ThirdPartyScripts } from "./third-party";

export async function ThirdPartyServer() {
  const { integrations } = await getSiteSettings();
  const hasOptional = Boolean(
    integrations.ga4MeasurementId ||
      integrations.clarityProjectId ||
      integrations.metaPixelId ||
      integrations.tiktokPixelId ||
      integrations.customScripts.some((s) => s.enabled && s.requiresConsent),
  );

  return (
    <>
      <ThirdPartyScripts integrations={integrations} />
      <ConsentBanner hasOptionalIntegrations={integrations.consentRequired && hasOptional} />
    </>
  );
}
