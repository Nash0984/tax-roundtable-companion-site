import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  CircleHelp,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { Link } from "wouter";
import {
  Breadcrumbs,
  CollapsibleNotice,
  External,
  SiteShell,
  safeHttpsHref,
} from "@/components/content-ui";
import { SiteWalkthrough } from "@/components/site-walkthrough";
import {
  plain,
  useSiteData,
  useTrainingData,
  type SiteShellData,
  type SiteTrainingData,
  type TrainingRoleRecord,
  type TrainingStepRecord,
  type TrainingStepResource,
} from "@/lib/site-data";
import {
  parseCompletedTrainingSteps,
  toggleCompletedTrainingStep,
} from "./training-progress";

const PROGRESS_KEY = "free-tax-prep-roundtable:training-progress:v1";

function readProgress(year: number, validIds: string[]) {
  try {
    return parseCompletedTrainingSteps(
      window.localStorage.getItem(`${PROGRESS_KEY}:${year}`),
      validIds,
    );
  } catch {
    return [];
  }
}

function formatTopic(topic: string) {
  return topic
    .split("-")
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

function ResourceList({
  resources,
  className = "",
}: {
  resources: TrainingStepResource[];
  className?: string;
}) {
  const usable = resources.filter((resource) => Boolean(safeHttpsHref(resource.url)));
  if (!usable.length) return null;
  return (
    <ul className={`training-resources ${className}`}>
      {usable.map((resource) => (
        <li key={resource.id}>
          <span className={`training-source training-source-${resource.sourceType}`}>
            {resource.sourceLabel}
            {resource.taxYear ? ` · Tax year ${resource.taxYear}` : ""}
          </span>
          {resource.topic && <span className="training-resource-topic">{formatTopic(resource.topic)}</span>}
          <External href={resource.url}>
            {plain(resource.title)}
            <ArrowUpRight size={14} aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </External>
          {resource.description && <p>{plain(resource.description)}</p>}
        </li>
      ))}
    </ul>
  );
}

function StepCard({
  step,
  number,
  complete,
  onToggle,
  heading: Heading,
}: {
  step: TrainingStepRecord;
  number: number;
  complete: boolean;
  onToggle: () => void;
  heading: "h3" | "h4";
}) {
  return (
    <li className={`training-step${complete ? " is-complete" : ""}`} id={`training-step-${step.id}`}>
      <span className="training-step-number" aria-hidden="true">
        {complete ? <Check size={18} /> : String(number).padStart(2, "0")}
      </span>
      <div className="training-step-content">
        <div className="training-step-meta">
          <span>{step.stageLabel}</span>
          {step.topic && <span>{formatTopic(step.topic)}</span>}
          {step.taxYear && <span>Tax year {step.taxYear}</span>}
        </div>
        <Heading>{plain(step.title)}</Heading>
        {step.description && <p>{plain(step.description)}</p>}
        <ResourceList resources={step.resources} />
        <button
          type="button"
          className="training-check"
          aria-pressed={complete}
          onClick={onToggle}
          data-testid={`button-training-step-${step.id}`}
        >
          {complete ? "Marked complete on this device" : "Mark this step complete"}
        </button>
      </div>
    </li>
  );
}

function RoleCard({
  role,
  selected,
  onToggle,
}: {
  role: TrainingRoleRecord;
  selected: boolean;
  onToggle: () => void;
}) {
  const inputId = `training-role-${role.id}`;
  return (
    <label className={`training-role-option${selected ? " is-selected" : ""}`} htmlFor={inputId}>
      <input
        id={inputId}
        type="checkbox"
        checked={selected}
        onChange={onToggle}
        data-testid={`input-training-role-${role.id}`}
      />
      <span className="training-role-check" aria-hidden="true">{selected ? <Check size={16} /> : null}</span>
      <span className="training-role-copy">
        <strong>{plain(role.title)}</strong>
        <span>{plain(role.duties)}</span>
      </span>
    </label>
  );
}

function RolePath({
  role,
  completed,
  onToggleStep,
}: {
  role: TrainingRoleRecord;
  completed: string[];
  onToggleStep: (id: string) => void;
}) {
  const roleSteps = role.steps.filter((step) => !step.isUniversal);
  return (
    <article className="training-role-path" aria-labelledby={`role-path-${role.id}`}>
      <header className="training-role-path-head">
        <div>
          <p className="eyebrow">Selected volunteer role</p>
          <h3 id={`role-path-${role.id}`}>{plain(role.title)}</h3>
          <p>{plain(role.duties)}</p>
        </div>
      </header>
      <div className="training-guidance">
        <div>
          <span className="training-guidance-label"><ShieldCheck size={16} /> Certification guidance</span>
          <p>{plain(role.certificationGuidance) || "Check current IRS role guidance and confirm requirements with your site coordinator."}</p>
        </div>
        {role.guideHref && role.guideLabel && (
          <Link href={role.guideHref} className="training-guide-link">
            {plain(role.guideLabel)} <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        )}
      </div>
      <ResourceList resources={role.resources} className="training-role-resources" />
      <h4 className="training-subhead">Learning steps for this role</h4>
      {roleSteps.length ? (
        <ol className="training-step-list">
          {roleSteps.map((step, index) => (
            <StepCard
              heading="h4"
              key={step.id}
              step={step}
              number={index + 1}
              complete={completed.includes(step.id)}
              onToggle={() => onToggleStep(step.id)}
            />
          ))}
        </ol>
      ) : (
        <p className="training-no-steps">No role-specific learning steps are published yet. Check current IRS guidance and confirm your duties with your site coordinator.</p>
      )}
      <p className="training-coordinator-note">
        <CircleHelp size={17} aria-hidden="true" />
        If a task, scope, or certification requirement is unclear, pause and ask your site coordinator.
      </p>
    </article>
  );
}

function TrainingPageContent({ data }: { data: SiteShellData & SiteTrainingData }) {
  const activeSeason = data.taxSeasons.find((season) => season.isActive);
  const allSteps = useMemo(() => {
    const map = new Map<string, TrainingStepRecord>();
    [...data.trainingSteps, ...data.trainingRoles.flatMap((role) => role.steps)].forEach((step) => {
      if (!map.has(step.id)) map.set(step.id, step);
    });
    return [...map.values()];
  }, [data.trainingRoles, data.trainingSteps]);
  const orderedIds = useMemo(() => allSteps.map((step) => step.id), [allSteps]);
  const [completed, setCompleted] = useState(() => readProgress(data.activeTaxYear, orderedIds));
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const universalSteps = allSteps.filter((step) => step.isUniversal);
  const selectedRoles = data.trainingRoles.filter((role) => selectedRoleIds.includes(role.id));

  useEffect(() => {
    setCompleted(readProgress(data.activeTaxYear, orderedIds));
  }, [data.activeTaxYear, orderedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        `${PROGRESS_KEY}:${data.activeTaxYear}`,
        JSON.stringify(completed.filter((id) => orderedIds.includes(id))),
      );
    } catch {
      // The checklist remains usable for this visit if storage is unavailable.
    }
  }, [completed, data.activeTaxYear, orderedIds]);

  useEffect(() => {
    function syncProgress(event: StorageEvent) {
      const key = `${PROGRESS_KEY}:${data.activeTaxYear}`;
      if (event.key === key || event.key === null) {
        setCompleted(parseCompletedTrainingSteps(event.key === null ? null : event.newValue, orderedIds));
      }
    }
    window.addEventListener("storage", syncProgress);
    return () => window.removeEventListener("storage", syncProgress);
  }, [data.activeTaxYear, orderedIds]);

  const toggleStep = (stepId: string) =>
    setCompleted((current) => toggleCompletedTrainingStep(current, stepId, orderedIds));

  const referenceLinks = data.links.filter(
    (link) => Boolean(link.isCoreTrainingReference) && Boolean(safeHttpsHref(link.url)),
  );
  const referenceLinkUrls = new Set(referenceLinks.map((link) => link.url));
  const allResourceRecords = allSteps
    .flatMap((step) => step.resources)
    .concat(data.trainingRoles.flatMap((role) => role.resources));
  const supplementalResources = allResourceRecords.filter(
    (resource, index) =>
      !referenceLinkUrls.has(resource.url) &&
      allResourceRecords.findIndex((item) => item.id === resource.id) === index,
  );
  const universalDone = universalSteps.filter((step) => completed.includes(step.id)).length;

  return (
    <SiteShell section="training">
      <div className="training-hero">
        <div className="wrap training-hero-inner">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Training" }]} />
          <div>
            <p className="eyebrow">
              Tax year {data.activeTaxYear}
              {activeSeason ? ` · ${activeSeason.filingSeasonYear} filing season` : ""}
            </p>
            <h1>Volunteer training</h1>
            <p className="lead">
              Pick your volunteer role, see the steps to complete, and open official IRS training
              links.
            </p>
          </div>
        </div>
      </div>
      <div className="wrap training-page">
        {!data.trainingReady ? (
          <section className="training-unavailable" role="status" aria-labelledby="training-unavailable-heading">
            <div className="training-unavailable-mark"><BookOpen size={22} aria-hidden="true" /></div>
            <div>
              <p className="eyebrow">Training reference</p>
              <h2 id="training-unavailable-heading">This section is being updated.</h2>
              <p>
                Role training steps are not published yet. Check the IRS and your site coordinator
                for current requirements.
              </p>
              {referenceLinks.length > 0 && (
                <ul className="training-quick-links">
                  {referenceLinks.map((link) => (
                    <li key={link.id}><External href={link.url}>{plain(link.title)}</External></li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : (
          <>
            <CollapsibleNotice
              tone="info"
              title="Reference only — not official certification"
              summary="Verify requirements with the IRS and your site; checklist saves only in this browser"
            >
              <p>
                Roundtable does not prepare returns, schedule appointments, issue certification, or
                track learner accounts. IRS requirements are official only when confirmed through
                IRS guidance and your site coordinator. Checklist marks are stored only in this
                browser for tax year {data.activeTaxYear}.
              </p>
            </CollapsibleNotice>

            <nav className="training-jump-nav" aria-label="On this page">
              <span>On this page</span>
              <a href="#site-walkthrough">Site tour</a>
              <a href="#universal-heading">Start here</a>
              <a href="#roles-heading">Pick roles</a>
              <a href="#paths-heading">Your steps</a>
              <a href="#sources-heading">IRS links</a>
              {data.trainingTracks.length > 0 && <a href="#tracks-heading">Certifications</a>}
            </nav>

            <div className="training-walkthrough-wrap">
              <SiteWalkthrough siteTitle={data.settings.site_title} surface="training" />
            </div>

            <section className="training-section" aria-labelledby="universal-heading">
              <div className="training-section-heading">
                <div>
                  <p className="eyebrow">Start here · Every volunteer</p>
                  <h2 id="universal-heading">Required for every volunteer</h2>
                  <p>
                    Every volunteer must pass the annual Volunteer Standards of Conduct test, sign
                    Form 13615, and confirm assigned duties with their site coordinator.
                  </p>
                </div>
                {universalSteps.length > 0 && (
                  <span className="training-progress-count">{universalDone} / {universalSteps.length} checked</span>
                )}
              </div>
              {universalSteps.length ? (
                <ol className="training-step-list training-universal-list">
                  {universalSteps.map((step, index) => (
                    <StepCard
                      heading="h3"
                      key={step.id}
                      step={step}
                      number={index + 1}
                      complete={completed.includes(step.id)}
                      onToggle={() => toggleStep(step.id)}
                    />
                  ))}
                </ol>
              ) : (
                <div className="training-empty">
                  <p>No universal steps are published yet. Check the IRS and your site coordinator for current requirements.</p>
                </div>
              )}
            </section>

            <section className="training-section training-role-selector" aria-labelledby="roles-heading">
              <div className="training-section-heading">
                <div>
                  <p className="eyebrow">Build your learning view</p>
                  <h2 id="roles-heading">Choose your volunteer roles</h2>
                  <p>Select every role that applies to combine their paths below.</p>
                </div>
                <span className="training-role-count">{selectedRoles.length} selected</span>
              </div>
              {data.trainingRoles.length ? (
                <div className="training-role-options" role="group" aria-label="Select all volunteer roles that apply">
                  {data.trainingRoles.map((role) => (
                    <RoleCard
                      key={role.id}
                      role={role}
                      selected={selectedRoleIds.includes(role.id)}
                      onToggle={() => setSelectedRoleIds((current) =>
                        current.includes(role.id)
                          ? current.filter((id) => id !== role.id)
                          : [...current, role.id],
                      )}
                    />
                  ))}
                </div>
              ) : (
                <div className="training-empty">
                  <p>No role paths are published yet. Use current IRS guidance and ask your coordinator before taking on a duty.</p>
                </div>
              )}
            </section>

            <section className="training-section" aria-labelledby="paths-heading">
              <div className="training-section-heading">
                <div>
                  <p className="eyebrow">Your selected duties</p>
                  <h2 id="paths-heading">Steps for your roles</h2>
                </div>
              </div>
              {selectedRoles.length ? (
                <div className="training-role-paths">
                  {selectedRoles.map((role) => (
                    <RolePath
                      key={role.id}
                      role={role}
                      completed={completed}
                      onToggleStep={toggleStep}
                    />
                  ))}
                </div>
              ) : (
                <div className="training-empty training-empty-select">
                  <div>
                    <h3>Select one or more roles above to see their learning steps.</h3>
                  </div>
                </div>
              )}
            </section>

            <section className="training-section training-sources" aria-labelledby="sources-heading">
              <div className="training-section-heading">
                <div>
                  <p className="eyebrow">Primary links</p>
                  <h2 id="sources-heading">IRS, partner and software links</h2>
                </div>
              </div>
              <CollapsibleNotice
                tone="info"
                title={`Browse all ${referenceLinks.length + supplementalResources.length} training references`}
                summary="Official IRS manuals, Link & Learn, TaxSlayer Practice Lab, and partner links"
              >
                {referenceLinks.length > 0 && (
                  <div className="training-reference-links">
                    <h3>IRS role guidance and core publications</h3>
                    <ul className="training-quick-links">
                      {referenceLinks.map((link) => (
                        <li key={link.id}>
                          <External href={link.url}>{plain(link.title)} <ExternalLink size={14} aria-hidden="true" /></External>
                          {link.description && <p>{plain(link.description)}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {supplementalResources.length > 0 && (
                  <ResourceList resources={supplementalResources} className="training-all-resources" />
                )}
              </CollapsibleNotice>
            </section>

            <section className="training-section" aria-labelledby="practice-lab-heading">
              <div className="training-section-heading">
                <div>
                  <p className="eyebrow">Software practice</p>
                  <h2 id="practice-lab-heading">TaxSlayer Practice Lab onboarding</h2>
                </div>
              </div>
              <div className="card">
                <ul className="bullets">
                  <li>
                    <strong>Fictional information only:</strong> Use made-up names, dates of birth,
                    and test SSNs. Never enter real taxpayer information in Practice Lab.
                  </li>
                  <li>
                    <strong>Check the printed PDF, not just the summary screen:</strong> The
                    on-screen summary can omit or round lines. Always open{" "}
                    <strong>View / Print Return</strong> and check the actual Form 1040 PDF before
                    answering certification questions.
                  </li>
                  <li>
                    <strong>Compare against Pub. 4189 and active errata:</strong> Check the updated
                    Pub. 4189 answer keys (including Scenarios 7–9) and{" "}
                    <Link href="/errata/">publication corrections</Link> for any Link &amp; Learn
                    scoring updates.
                  </li>
                </ul>
                <p className="hint">
                  <External href="https://vita.taxslayerpro.com/IRStraining/en/Account/Access">
                    Open TaxSlayer Practice Lab <ExternalLink size={14} aria-hidden="true" />
                  </External>{" "}
                  ·{" "}
                  <Link href="/guides/vita-tce-certification-and-form-13615/">
                    Certification &amp; Form 13615 guide
                  </Link>
                </p>
              </div>
            </section>

            {data.trainingTracks.length > 0 && (
              <section className="training-section training-tracks" aria-labelledby="tracks-heading">
                <div className="training-section-heading">
                  <div>
                    <p className="eyebrow">IRS certification levels</p>
                    <h2 id="tracks-heading">Certification reference</h2>
                  </div>
                </div>
                <div className="training-track-list">
                  {data.trainingTracks.map((track) => (
                    <article className="training-track" key={track.id}>
                      {track.kicker && <span>{plain(track.kicker)}</span>}
                      <h3>{plain(track.title)}</h3>
                      <p>{plain(track.description)}</p>
                      {track.guideHref && track.guideLabel && (
                        <Link href={track.guideHref}>{plain(track.guideLabel)} <ArrowUpRight size={15} aria-hidden="true" /></Link>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </SiteShell>
  );
}

export function TrainingPage() {
  const site = useSiteData();
  const training = useTrainingData();
  const data = useMemo(
    () => (site.data && training.data ? { ...site.data, ...training.data } : undefined),
    [site.data, training.data],
  );
  const error = site.error ?? training.error;
  const refetch = () => {
    if (!site.data) site.refetch();
    if (!training.data) void training.refetch();
  };
  if (!data && !error) {
    return (
      <SiteShell section="training">
        <div className="wrap training-loading" role="status" aria-live="polite" aria-label="Loading training reference">
          <div className="training-skeleton training-skeleton-title" />
          <div className="training-skeleton" />
          <div className="training-skeleton training-skeleton-card" />
          <div className="training-skeleton training-skeleton-card" />
        </div>
      </SiteShell>
    );
  }
  if (!data) {
    return (
      <SiteShell section="training">
        <div className="wrap training-error" role="alert">
          <p className="eyebrow">Training reference</p>
          <h1>We couldn’t load the current learning data.</h1>
          <p>Please try again. For current requirements, check IRS guidance or ask your site coordinator.</p>
          <button type="button" className="btn" onClick={refetch} data-testid="button-retry-training">Try again</button>
        </div>
      </SiteShell>
    );
  }
  return <TrainingPageContent key={data.activeTaxYear} data={data} />;
}
