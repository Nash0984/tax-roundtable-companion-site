import { Link } from "wouter";
import {
  Breadcrumbs,
  External,
  PrepReferenceSubnav,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";

function TaxpayerResourcesContent() {
  return (
    <SiteShell section="guides">
      <div className="wrap page">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "Tax prep reference", href: "/guides/" },
            { label: "LITC & TAS referrals" },
          ]}
        />
        <PrepReferenceSubnav active="guides" />
        <h1>Taxpayer resolution: LITC &amp; TAS referrals</h1>
        <p className="lead">
          Where to send a client when their problem is outside VITA/TCE scope — audits, back-tax
          collection, refund offsets, or more than three prior years of unfiled returns.
        </p>

        <div className="alert alert-warn" role="alert">
          <p>
            <strong>Hold before filing — Offset Bypass Refund (OBR):</strong> If a client expects a
            refund, has a past-due federal tax debt, and is facing immediate economic hardship (such
            as utility shutoff or eviction), contact the IRS (<strong>1-800-829-1040</strong>) or
            the Taxpayer Advocate Service (TAS){" "}
            <em>prior to or right when filing</em>, before the IRS processes the return and offsets
            the refund. The original return must still be filed with the IRS (sending a copy to TAS
            does not file it). OBR applies only to federal tax debts, not non-tax Treasury Offset
            Program (TOP) offsets (child support, federal student loans, or state debt). Call TOP
            at <strong>1-800-304-3107</strong> to check for non-tax offsets.
          </p>
        </div>

        <section className="card" aria-labelledby="litc-vs-tas-heading">
          <h2 id="litc-vs-tas-heading">LITC vs. Taxpayer Advocate Service (TAS)</h2>
          <ul className="content-bullets">
            <li>
              <strong>Low Income Taxpayer Clinic (LITC):</strong> Independent free or low-cost
              representation for audits, appeals, collection disputes, and Tax Court (generally for
              incomes up to 250% of the federal poverty guidelines).
            </li>
            <li>
              <strong>Taxpayer Advocate Service (TAS):</strong> Independent organization within the
              IRS (<strong>1-877-777-4778</strong>,{" "}
              <External href="https://www.irs.gov/pub/irs-pdf/f911.pdf">Form 911</External>) for
              economic hardship, systemic delays, or unresolved IRS account problems.
            </li>
          </ul>
          <p className="hint">
            <External href="https://www.taxpayeradvocate.irs.gov/about-us/low-income-taxpayer-clinics-litc/">
              Find a local LITC (TAS directory)
            </External>{" "}
            ·{" "}
            <External href="https://www.irs.gov/pub/irs-pdf/p4134.pdf">
              IRS Pub. 4134 — Low Income Taxpayer Clinic List (PDF)
            </External>{" "}
            · <Link href="/tools/?tab=balance-due-hardship">Check 250% poverty guideline</Link>
          </p>
        </section>

        <section className="card stack-gap" aria-labelledby="collection-options-heading">
          <h2 id="collection-options-heading">Collection alternatives &amp; 6-year compliance</h2>
          <ul className="content-bullets">
            <li>
              <strong>Currently Not Collectible (CNC):</strong> If basic living expenses leave no
              ability to pay, an LITC or TAS can help request CNC status to pause IRS levies and
              collection calls while the debt remains on the account.
            </li>
            <li>
              <strong>Offer in Compromise (OIC):</strong> Form 656 lets eligible taxpayers settle
              for less than the full balance when full payment is unlikely. Out of VITA/TCE scope —
              refer to an LITC.
            </li>
            <li>
              <strong>6-year filing compliance rule:</strong> The IRS generally requires the last 6
              years of returns to be filed before approving an Offer in Compromise or an installment
              agreement. However, Currently Not Collectible (CNC) economic-hardship status and
              hardship levy releases (IRC &sect; 6343(e)) can still be granted even with unfiled
              returns, so do not delay referring a client in immediate hardship. VITA/TCE sites can
              only prepare the current year plus the prior 3 years; refer older unfiled years to an
              LITC or qualified preparer.
            </li>
          </ul>
          <p className="hint">
            Related:{" "}
            <Link href="/tools/?tab=post-filing-flags">IRS letter dates &amp; Tax Court check</Link>{" "}
            · <Link href="/letters-and-rejects/">IRS letters and e-file rejects lookup</Link> ·{" "}
            <Link href="/guides/irs-letters-identity-theft-and-litc-tas-referrals/">
              IRS letters, identity theft &amp; LITC/TAS guide
            </Link>{" "}
            · <Link href="/handouts/">Printable client handouts</Link>
          </p>
        </section>
      </div>
    </SiteShell>
  );
}

export function TaxpayerResourcesPage() {
  return <SiteDataGate section="guides">{() => <TaxpayerResourcesContent />}</SiteDataGate>;
}
