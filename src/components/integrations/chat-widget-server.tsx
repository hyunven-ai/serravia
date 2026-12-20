import { getSiteSettings } from "@/lib/site-settings";
import { ChatWidget } from "./chat-widget";

export async function ChatWidgetServer() {
  const { branding, integrations } = await getSiteSettings();
  return <ChatWidget chat={integrations.chat} fallbackWhatsapp={branding.contact.whatsapp} />;
}
