import { AssistantChat } from "@/components/assistant-chat";
import { Breadcrumbs, SiteDataGate, SiteShell } from "@/components/content-ui";

export function AssistantPage() {
  return (
    <SiteDataGate section="assistant">
      {(data) => (
        <SiteShell section="assistant">
          <section className="section-intro assistant-page-intro">
            <div className="wrap">
              <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Tax law assistant" }]} />
              <h1>Tax law assistant</h1>
              <p className="lead">
                Ask a tax-prep question and check the IRS sources and volunteer guides it cites.
                Not an official IRS service.
              </p>
              <p className="hint">Never enter taxpayer names, SSNs, emails, or phone numbers.</p>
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
