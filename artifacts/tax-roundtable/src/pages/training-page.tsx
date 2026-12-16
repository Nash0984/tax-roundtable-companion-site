import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import { Link } from "wouter";
import {
  Breadcrumbs,
  External,
  SiteDataGate,
  SiteShell,
  safeHttpsHref,
} from "@/components/content-ui";
import { plain, type SiteBootstrapData } from "@/lib/site-data";
import type { SiteLink } from "@/site-content/site-content-types";

function findLink(links: SiteLink[], id: string): SiteLink | undefined {
  return links.find((item) => item.id === id && Boolean(safeHttpsHref(item.url)));
}

function TrainingPageContent({ data }: { data: SiteBootstrapData }) {
  const trainingLinks = data.links.filter(
    (item) => item.kind === "training" && Boolean(safeHttpsHref(item.url)),
  );
  const practiceLab = findLink(data.links, "taxslayer-practice-lab");
  const pub5683 = findLink(data.links, "pub-5683-vita-tce-scope");

  const linkAndLearn = findLink(trainingLinks, "irs-link-and-learn-taxes");
  const vitaTceCentral = findLink(trainingLinks, "irs-vita-tce-central");
  const pub4961 = findLink(trainingLinks, "irs-pub-4961-ethics");
  const pub5101 = findLink(trainingLinks, "irs-pub-5101-intake-qr");
  const pub4491 = findLink(trainingLinks, "irs-pub-4491-training-guide");

  const trainingPortals = [
    ...trainingLinks.filter((item) => !item.url.toLowerCase().endsWith(".pdf")),
    ...(practiceLab ? [practiceLab] : []),
  ];
  const trainingPublications = [
    ...trainingLinks.filter((item) => item.url.toLowerCase().endsWith(".pdf")),
    ...(pub5683 ? [pub5683] : []),
  ];

  const certGuidesCount = data.guides.filter((guide) =>
    guide.starterSets.includes("Cert exam and guide updates"),
  ).length;
  const activeCorrectionsCount = data.corrections.filter((item) => item.showOnSite).length;

  return (
    <SiteShell section="training">
      <div className="calendar-intro">
        <div className="wrap calendar-intro-grid">
          <div>
            <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Training" }]} />
            <p className="eyebrow">Official IRS training &amp; certification</p>
            <h1>Prepare for VITA and TCE certification.</h1>
            <p className="lead">
              Every official IRS e-learning course, practice lab, and certification exam in one
              place—organized in the annual IRS certification sequence alongside Roundtable study
              guides and Pub corrections.
            </p>
          </div>
          <div className="calendar-stamp" aria-label="Annual certification requirement">
            <GraduationCap size={20} aria-hidden="true" />
            <strong>Required every filing season</strong>
            <span>Ethics + Intake/QR + Tax Law on official IRS portals</span>
          </div>
        </div>
      </div>

      <div className="wrap page calendar-page">
        <div className="alert alert-info">
          <strong>External IRS portals only.</strong> Free Tax Prep Roundtable is not an official
          IRS website and does not host certification exams or store volunteer test records. All
          training links below go directly to official IRS or TaxSlayer VITA/TCE portals.
        </div>

        <section aria-labelledby="cert-path-heading" className="training-section">
          <div className="calendar-controls">
            <div>
              <h2 id="cert-path-heading">Annual certification path</h2>
              <p className="muted">
                Follow the official IRS VITA/TCE certification sequence before your first shift.
              </p>
            </div>
            {linkAndLearn && (
              <a
                className="btn"
                href={safeHttpsHref(linkAndLearn.url)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="button-open-link-and-learn"
              >
                Open Link &amp; Learn Taxes
                <ArrowUpRight size={16} aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </div>

          <ol className="process-list">
            <li className="process-step">
              <h3>Complete required ethics and intake training</h3>
              <p>
                Every VITA and TCE volunteer—greeters, intake specialists, preparers, quality
                reviewers, and coordinators—must complete Volunteer Standards of Conduct (Ethics)
                and Intake/Interview &amp; Quality Review training each filing season.
              </p>
              <div className="process-links">
                {pub4961 && <External href={pub4961.url}>Pub. 4961 (Ethics Training)</External>}
                {pub5101 && (
                  <External href={pub5101.url}>Pub. 5101 (Intake/Interview &amp; QR)</External>
                )}
              </div>
            </li>

            <li className="process-step">
              <h3>Study your tax-law track in Link &amp; Learn Taxes</h3>
              <p>
                Work through the self-paced IRS lessons and skill workouts for your role (Basic,
                Advanced, or specialty tracks) in English or Spanish, using Pub. 4491 and Pub. 4012
                as open-book references.
              </p>
              <div className="process-links">
                {linkAndLearn && <External href={linkAndLearn.url}>IRS Link &amp; Learn Taxes</External>}
                {pub4491 && <External href={pub4491.url}>Pub. 4491 (Training Guide)</External>}
              </div>
            </li>

            <li className="process-step">
              <h3>Practice hands-on in the Tax Software Practice Lab</h3>
              <p>
                Prepare sample returns in the official TaxSlayer VITA/TCE Practice Lab to build
                muscle memory on intake sheets, W-2/1099 entry, credits, and quality-review checks
                before taking the exam.
              </p>
              <div className="process-links">
                {practiceLab && (
                  <External href={practiceLab.url}>TaxSlayer VITA/TCE Practice Lab</External>
                )}
              </div>
            </li>

            <li className="process-step">
              <h3>Pass your open-book exam and sign Form 13615 in VITA/TCE Central</h3>
              <p>
                Complete your certification tests in VITA/TCE Central (IRS requires 80% or higher to
                pass), then download and sign your Volunteer Standards of Conduct Agreement (Form
                13615) for your site coordinator.
              </p>
              <div className="process-links">
                {vitaTceCentral && (
                  <External href={vitaTceCentral.url}>VITA/TCE Central (Certification Portal)</External>
                )}
              </div>
            </li>
          </ol>
        </section>

        <section aria-labelledby="tracks-heading" className="training-section">
          <h2 id="tracks-heading">IRS certification tracks</h2>
          <p className="muted" style={{ marginBottom: 20 }}>
            Mirrors the course tracks on IRS Link &amp; Learn Taxes so volunteers know what each
            level covers and which Roundtable guides match it.
          </p>
          <div className="track-grid">
            <article className="track-card">
              <p className="calendar-kicker">Core preparer</p>
              <h3>Basic</h3>
              <p>
                Filing basics, filing status, dependents, wages, interest, retirement and Social
                Security income, standard deduction, EIC, Child Tax Credit, and education credits.
              </p>
              <div className="track-card-foot">
                <Link href="/guides/?topic=tax-law-and-forms">Browse tax law guides</Link>
              </div>
            </article>

            <article className="track-card">
              <p className="calendar-kicker">Full-scope preparer</p>
              <h3>Advanced</h3>
              <p>
                Everything in Basic plus in-scope Schedule C self-employment, capital gains,
                Premium Tax Credit, Health Savings Accounts, and amended or prior-year returns.
              </p>
              <div className="track-card-foot">
                <Link href="/guides/?topic=virtual-diy-and-scope&year=all">Check VITA/TCE scope</Link>
              </div>
            </article>

            <article className="track-card">
              <p className="calendar-kicker">Specialty modules</p>
              <h3>Military, International &amp; Foreign Student</h3>
              <p>
                Military income and adjustments, foreign tax credit, residency status, nonresident
                income, tax treaties, and Individual Taxpayer Identification Numbers (ITINs).
              </p>
              <div className="track-card-foot">
                <Link href="/guides/?topic=itin-caa-and-immigrant-support&year=all">
                  ITIN &amp; specialty guides
                </Link>
              </div>
            </article>

            <article className="track-card">
              <p className="calendar-kicker">Site leadership &amp; QR</p>
              <h3>Site Coordinator &amp; Quality Reviewer</h3>
              <p>
                Quality Site Requirements, Form 13614-C intake review, independent second-person
                quality review, software setup, and volunteer certification tracking.
              </p>
              <div className="track-card-foot">
                <Link href="/guides/?starter=New+coordinator+starter&year=all">
                  New coordinator starter
                </Link>
              </div>
            </article>
          </div>
        </section>

        <section aria-labelledby="official-resources-heading" className="training-section">
          <h2 id="official-resources-heading">Official IRS training resources</h2>
          <p className="muted" style={{ marginBottom: 20 }}>
            Every URL below is stored in the live reference database and points directly to IRS.gov,
            VITA/TCE Central, or the official TaxSlayer Practice Lab.
          </p>
          <div className="grid grid-2">
            <section className="card">
              <h3>Training &amp; certification portals</h3>
              <ul className="flist" data-testid="list-training-portals">
                {trainingPortals.map((item) => (
                  <li className="fitem" key={item.id}>
                    <span className="f-ic" aria-hidden="true">
                      <ExternalLink size={18} />
                    </span>
                    <div className="f-body">
                      <h4>
                        <External href={item.url}>{plain(item.title)}</External>
                      </h4>
                      {item.description && <p>{item.description}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card">
              <h3>Official IRS training publications (PDF)</h3>
              <ul className="flist" data-testid="list-training-publications">
                {trainingPublications.map((item) => (
                  <li className="fitem" key={item.id}>
                    <span className="f-ic" aria-hidden="true">
                      <FileText size={18} />
                    </span>
                    <div className="f-body">
                      <h4>
                        <External href={item.url}>{plain(item.title)}</External>
                      </h4>
                      {item.description && <p>{item.description}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </section>

        <section aria-labelledby="best-practices-heading" className="training-section">
          <h2 id="best-practices-heading">Study &amp; quality-review best practices</h2>
          <div className="alert alert-warn" style={{ marginBottom: 20 }}>
            <p>
              <strong>
                <AlertTriangle
                  size={16}
                  aria-hidden="true"
                  style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }}
                />
                Check Pub corrections before taking the open-book exam.
              </strong>{" "}
              IRS training publications occasionally carry prior-year thresholds or typos. Review
              our {activeCorrectionsCount} active{" "}
              <Link href="/errata/">Pub corrections</Link> before relying on a printed table in
              Pub. 4012 or Pub. 4491.
            </p>
          </div>

          <div className="grid grid-2">
            <div className="card">
              <h3>Quality-review habits to practice early</h3>
              <ul className="plain">
                <li>
                  <strong>Always verify current-year limits against IRS sources</strong> — never
                  rely on memorized thresholds from a prior filing season.
                </li>
                <li>
                  <strong>Confirm filing status and dependents first</strong> — review Form 13614-C
                  answers with the taxpayer before entering income documents.
                </li>
                <li>
                  <strong>Double-check scope before starting</strong> — confirm every form on the
                  return matches your certification level and site scope.
                </li>
                <li>
                  <strong>Verify credits, adjustments, and carryforwards</strong> — check Schedule 1
                  adjustments, Child Tax Credit, EIC, education credits, and prior-year carryovers.
                </li>
              </ul>
            </div>

            <div className="card">
              <h3>Roundtable study companions</h3>
              <ul className="flist">
                <li className="fitem">
                  <span className="f-ic" aria-hidden="true">
                    <BookOpen size={18} />
                  </span>
                  <div className="f-body">
                    <h4>
                      <Link href="/guides/?starter=Cert+exam+and+guide+updates&year=all">
                        Cert exam and guide updates ({certGuidesCount}{" "}
                        {certGuidesCount === 1 ? "guide" : "guides"})
                      </Link>
                    </h4>
                    <p>Short desk guides written around common certification and season-change questions.</p>
                  </div>
                </li>
                <li className="fitem">
                  <span className="f-ic" aria-hidden="true">
                    <ShieldCheck size={18} />
                  </span>
                  <div className="f-body">
                    <h4>
                      <Link href="/errata/">Pub corrections ({activeCorrectionsCount} active)</Link>
                    </h4>
                    <p>Known Pub. 4012 and training-material errors checked against IRS primary sources.</p>
                  </div>
                </li>
                <li className="fitem">
                  <span className="f-ic" aria-hidden="true">
                    <CalendarDays size={18} />
                  </span>
                  <div className="f-body">
                    <h4>
                      <Link href="/calendar/">Tax-season calendar &amp; partner trainings</Link>
                    </h4>
                    <p>IRS filing-season dates alongside moderator-approved partner training webinars.</p>
                  </div>
                </li>
                <li className="fitem">
                  <span className="f-ic" aria-hidden="true">
                    <CheckCircle2 size={18} />
                  </span>
                  <div className="f-body">
                    <h4>
                      <Link href="/files/">Forms &amp; desk aids</Link>
                    </h4>
                    <p>Current IRS publications, volunteer alerts, and site-coordinator links.</p>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}

export function TrainingPage() {
  return (
    <SiteDataGate section="training">
      {(data) => <TrainingPageContent data={data} />}
    </SiteDataGate>
  );
}
