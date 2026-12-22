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
                Ask a tax-preparation question and review the volunteer references and official IRS
                sources cited in the response. This tool is not an IRS service and does not replace
                IRS guidance or site procedures.
              </p>
              <p className="hint">Do not enter taxpayer or client details. Questions are checked for common taxpayer-ID, email and phone patterns.</p>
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
