import type { Metadata } from "next";
import { AssistantChat } from "@/page-parts/assistant/chat";
import { Breadcrumbs, SitePage } from "@/page-parts/site-page";
import { loadPublicSiteContent } from "@/site-content/load-site-content";
import { SECTION_NAMES } from "@/site-settings/site-settings";

export const metadata: Metadata = { title: SECTION_NAMES.assistant };

// Live site only. The demo copy has no server, so it has no chat.
export default async function AssistantPage() {
  const content = await loadPublicSiteContent();
  return (
    <SitePage section="assistant" contentAsOf={content.contentAsOf}>
      <div className="wrap page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: SECTION_NAMES.assistant }]} />
        <h1>Ask the guides</h1>
        <p className="lead">Plain answers with the source next to them. Nothing you type is saved.</p>
        <AssistantChat />
      </div>
    </SitePage>
  );
}
