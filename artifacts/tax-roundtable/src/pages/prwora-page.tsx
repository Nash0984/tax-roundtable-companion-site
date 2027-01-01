import { Link } from "wouter";
import { RefundableCreditsCheck } from "@/components/refundable-credits-check";
import {
  Breadcrumbs,
  External,
  PrepReferenceSubnav,
  SiteShell,
} from "@/components/content-ui";

export function PrworaPage() {
  return (
    <SiteShell section="guides">
      <div className="wrap page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Tax prep reference", href: "/guides/" }, { label: "Refundable credits check" }]} />
        <PrepReferenceSubnav active="prwora" />
        <h1>Refundable credits check</h1>
        <p className="lead">
          Some credits pay out money above the tax owed. A federal rule now limits that part to U.S.
          citizens, U.S. nationals and qualified aliens (the federal law&apos;s term for certain eligible noncitizens). See which credits fit the people on a return.
        </p>
        <RefundableCreditsCheck />
        <div className="btn-row actions" style={{ marginTop: "20px" }}>
          <Link className="btn btn-outline" href="/law-watch/">
            2027 rule changes &amp; effective dates
          </Link>
          <Link className="btn btn-outline" href="/handouts/refund-asset-shield-6409-client-sheet/">
            Print 12-month refund protection handout
          </Link>
          <Link className="btn btn-outline" href="/guides/itin-form-w7-and-prwora-refundable-credit-rules/">
            Read the ITIN and refundable credits guide
          </Link>
          <External href="https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of-the-personal-responsibility-and-work-opportunity-reconciliation-act-of-1996-to-the">
            Read the rule, T.D. 10064 (91 FR 85190)
          </External>
        </div>
      </div>
    </SiteShell>
  );
}
