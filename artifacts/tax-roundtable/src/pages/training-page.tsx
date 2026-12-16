import { useEffect, useMemo, useState } from "react";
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
import {
  parseCompletedTrainingSteps,
  toggleCompletedTrainingStep,
} from "./training-progress";

const TRAINING_PROGRESS_KEY = "free-tax-prep-roundtable:training-progress:v1";

function readTrainingProgress(key: string, validIds: string[]): string[] {
  try {
    return parseCompletedTrainingSteps(window.localStorage.getItem(key), validIds);
  } catch {
    return [];
  }
}

function TrainingProgress({
  activeTaxYear,
  completed,
  steps,
}: {
  activeTaxYear: number;
  completed: string[];
  steps: SiteBootstrapData["trainingSteps"];
}) {
  const nextStep = steps.find((step) => !completed.includes(step.id));
  if (steps.length === 0) return null;
  return (
    <section className="training-progress" aria-labelledby="training-progress-heading">
      <div className="training-progress-copy">
        <p className="eyebrow">Your study checklist · Tax year {activeTaxYear}</p>
        <h2 id="training-progress-heading">
          {!nextStep
            ? "Your study path is checked off"
            : completed.length > 0
              ? "Pick up where you left off"
              : "Start your learning path"}
        </h2>
        <p className="training-progress-status" role="status" aria-live="polite">
          {completed.length} of {steps.length} steps checked off on this device.
        </p>
        <label className="sr-only" htmlFor="training-progress-value">
          Training checklist progress
        </label>
        <progress
          className="training-progress-bar"
          id="training-progress-value"
          max={steps.length}
          value={completed.length}
        />
      </div>
      <div className="training-progress-action">
        {!nextStep ? (
          <a className="btn btn-outline" href="#tracks-heading">
            Review another certification track
          </a>
        ) : (
          <a
            className="btn"
            href={`#training-step-${nextStep.id}`}
            data-testid="link-continue-training"
          >
            Continue: {nextStep.title}
          </a>
        )}
        {nextStep && (
          <a className="training-progress-secondary" href="#tracks-heading">
            Choose a certification track
          </a>
        )}
        <p>
          Saved only in this browser. This checklist does not verify certification or store exam
          results.
        </p>
      </div>
    </section>
  );
}

function TrainingPageContent({ data }: { data: SiteBootstrapData }) {
  const storageKey = `${TRAINING_PROGRESS_KEY}:${data.activeTaxYear}`;
  const stepIds = useMemo(() => data.trainingSteps.map((step) => step.id), [data.trainingSteps]);
  const [completed, setCompleted] = useState<string[]>(() =>
    readTrainingProgress(storageKey, stepIds),
  );

  useEffect(() => {
    const validCompleted = completed.filter((stepId) => stepIds.includes(stepId));
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(validCompleted));
    } catch {
      // Progress remains usable for this visit if browser storage is unavailable.
    }
  }, [completed, storageKey, stepIds]);

  useEffect(() => {
    function syncProgress(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) {
        setCompleted(
          parseCompletedTrainingSteps(event.key === null ? null : event.newValue, stepIds),
        );
      }
    }

    window.addEventListener("storage", syncProgress);
    return () => window.removeEventListener("storage", syncProgress);
  }, [storageKey, stepIds]);

  const trainingLinks = data.links.filter(
    (item) => item.kind === "training" && Boolean(safeHttpsHref(item.url)),
  );
  const primaryTrainingResource = trainingLinks.find(
    (item) => !item.url.toLowerCase().endsWith(".pdf"),
  );
  const trainingPortals = trainingLinks.filter(
    (item) => !item.url.toLowerCase().endsWith(".pdf"),
  );
  const trainingPublications = trainingLinks.filter((item) =>
    item.url.toLowerCase().endsWith(".pdf"),
  );

  const certStarter = data.starterSets.find((starter) => starter.label === "Cert exam and guide updates");
  const certGuidesCount = certStarter
    ? data.guides.filter((guide) => guide.starterSets.includes(certStarter.label)).length
    : 0;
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

        <TrainingProgress
          activeTaxYear={data.activeTaxYear}
          completed={completed}
          steps={data.trainingSteps}
        />

        <section aria-labelledby="cert-path-heading" className="training-section">
          <div className="calendar-controls">
            <div>
              <h2 id="cert-path-heading">Annual certification path</h2>
              <p className="muted">
                Follow the official IRS VITA/TCE certification sequence before your first shift.
              </p>
            </div>
            {primaryTrainingResource && (
              <a
                className="btn"
                href={safeHttpsHref(primaryTrainingResource.url)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="button-open-link-and-learn"
              >
                Open {plain(primaryTrainingResource.title)}
                <ArrowUpRight size={16} aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </div>

          {data.trainingSteps.length > 0 ? (
            <ol className="process-list">
              {data.trainingSteps.map((step) => {
                const isComplete = completed.includes(step.id);
                return (
                  <li
                    className={`process-step${isComplete ? " is-complete" : ""}`}
                    id={`training-step-${step.id}`}
                    key={step.id}
                  >
                    <h3>{plain(step.title)}</h3>
                    <p>{plain(step.description)}</p>
                    {step.resources.length > 0 && (
                      <div className="process-links">
                        {step.resources.map((resource) => (
                          <External href={resource.url} key={resource.id}>
                            {plain(resource.title)}
                          </External>
                        ))}
                      </div>
                    )}
                    <button
                      className="training-step-toggle"
                      type="button"
                      aria-pressed={isComplete}
                      onClick={() =>
                        setCompleted((current) =>
                          toggleCompletedTrainingStep(current, step.id, stepIds),
                        )
                      }
                    >
                      {isComplete ? "Completed on this device" : "Mark complete"}
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="empty-panel">
              <div>
                <h3>No learning steps are published yet</h3>
                <p>Training steps will appear here when they are added to the site.</p>
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="tracks-heading" className="training-section">
          <h2 id="tracks-heading">IRS certification tracks</h2>
          <p className="muted" style={{ marginBottom: 20 }}>
            Mirrors the course tracks on IRS Link &amp; Learn Taxes so volunteers know what each
            level covers and which Roundtable guides match it.
          </p>
          {data.trainingTracks.length > 0 ? (
            <div className="track-grid">
              {data.trainingTracks.map((track) => (
                <article className="track-card" key={track.id}>
                  {track.kicker && <p className="calendar-kicker">{plain(track.kicker)}</p>}
                  <h3>{plain(track.title)}</h3>
                  <p>{plain(track.description)}</p>
                  {track.guideHref && track.guideLabel && (
                    <div className="track-card-foot">
                      <Link href={track.guideHref}>{plain(track.guideLabel)}</Link>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="muted">No certification tracks are published yet.</p>
          )}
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
      {(data) => <TrainingPageContent key={data.activeTaxYear} data={data} />}
    </SiteDataGate>
  );
}
