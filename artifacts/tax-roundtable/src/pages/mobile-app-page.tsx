import { Link } from "wouter";
import { Breadcrumbs, SiteShell } from "@/components/content-ui";

export function MobileAppPage() {
  return (
    <SiteShell section="guides">
      <div className="wrap page">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "Mobile & Android app" },
          ]}
        />
        <h1>Mobile and Android companion app</h1>
        <p className="lead">
          Use Free Tax Prep Roundtable on Android and iOS at the intake desk, quality review table,
          or training session. The companion app uses the same live reference API as this website
          and collects no taxpayer personal data.
        </p>

        <section className="card stack-gap" aria-labelledby="mobile-features-heading">
          <h2 id="mobile-features-heading">What is included in the app</h2>
          <ul className="content-bullets">
            <li>
              <strong>Offline-cached tax figures:</strong> Active and prior tax-year thresholds stay
              readable on your phone even when site Wi-Fi drops.
            </li>
            <li>
              <strong>Unified IRS letters and e-file rejects:</strong> Search notices such as CP75
              or 5071C and TaxSlayer reject codes such as IND-507-01 or F8962-070 with spaced or
              embedded queries.
            </li>
            <li>
              <strong>Cited Tax law assistant:</strong> Ask questions about VITA/TCE rules and get
              source-checked answers linked to official IRS publications.
            </li>
            <li>
              <strong>Quick-launch web calculators:</strong> Open the{" "}
              <Link href="/prwora/">Refundable credits check</Link>,{" "}
              <Link href="/tools/">Calculators and checks</Link>, and{" "}
              <Link href="/handouts/">Printable handouts</Link> directly inside the in-app browser.
            </li>
          </ul>
        </section>

        <section className="card stack-gap" aria-labelledby="android-pwa-heading">
          <h2 id="android-pwa-heading">Option 1: Add to your home screen (Android &amp; iOS)</h2>
          <h3>Android (Chrome)</h3>
          <ol className="steps">
            <li>Open this site in Chrome on your Android phone or tablet.</li>
            <li>Tap the three-dot menu in the top-right corner of Chrome.</li>
            <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>Launch <strong>Tax Roundtable</strong> from your home screen in standalone view.</li>
          </ol>
          <h3>iPhone &amp; iPad (Safari)</h3>
          <ol className="steps">
            <li>Open this site in Safari on your iPhone or iPad.</li>
            <li>Tap the <strong>Share</strong> button (square with an arrow pointing up).</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
            <li>Launch <strong>Tax Roundtable</strong> from your home screen.</li>
          </ol>
          <p className="stack-gap">
            Once visited online, key read-only references (tax figures, IRS letters and rejects,
            handouts, training, and calculators) remain cached offline through the web service
            worker. Live search and the Tax law assistant require an internet connection.
          </p>
        </section>

        <section className="card stack-gap" aria-labelledby="android-native-heading">
          <h2 id="android-native-heading">Option 2: Native companion app</h2>
          <p>
            Site coordinators and volunteer testers can request the preview Android build or watch
            for the Google Play release once store distribution is published. Build and signing
            instructions for maintainers live in the project documentation.
          </p>
          <p>
            Once verified for the release app, supported reference links (tax figures, IRS letters
            and rejects, and the Tax law assistant) will open directly inside the installed Android
            app.
          </p>
        </section>

        <section className="card stack-gap" aria-labelledby="mobile-privacy-heading">
          <h2 id="mobile-privacy-heading">Zero-PII reminder</h2>
          <p>
            Never enter client names, Social Security numbers, ITINs, or bank account numbers in the
            mobile app or on this website. See the <Link href="/privacy/">Privacy</Link> page for
            details on what data is cached locally and sent to the API.
          </p>
          <p>
            Jump to: <Link href="/figures/">Tax numbers</Link> ·{" "}
            <Link href="/letters-and-rejects/">IRS letters and rejects</Link> ·{" "}
            <Link href="/tools/">Calculators and checks</Link> ·{" "}
            <Link href="/assistant/">Tax law assistant</Link>
          </p>
        </section>
      </div>
    </SiteShell>
  );
}
