import { AssistantChat } from "@/components/assistant-chat";
import { Breadcrumbs, SiteDataGate, SiteShell } from "@/components/content-ui";
import { PERSONAL_DETAILS_GUIDANCE } from "@/privacy/find-taxpayer-id-numbers";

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
              <p className="hint">{PERSONAL_DETAILS_GUIDANCE}</p>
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
