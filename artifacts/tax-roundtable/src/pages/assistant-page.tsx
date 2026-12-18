import { AssistantChat } from "@/components/assistant-chat";
import { Breadcrumbs, SiteDataGate, SiteShell } from "@/components/content-ui";

export function AssistantPage() {
  return (
    <SiteDataGate section="assistant">
      {(data) => (
        <SiteShell section="assistant">
          <section className="section-intro assistant-page-intro">
            <div className="wrap">
              <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Tax Law Assistant" }]} />
              <h1>Tax Law Assistant</h1>
              <p className="lead">
                Streaming answers grounded in VITA/TCE volunteer references, tax-year parameters,
                and official IRS publications.
              </p>
            </div>
          </section>
          <div className="wrap page assistant-page-body">
            <AssistantChat variant="page" data={data} />
          </div>
        </SiteShell>
      )}
    </SiteDataGate>
  );
}
