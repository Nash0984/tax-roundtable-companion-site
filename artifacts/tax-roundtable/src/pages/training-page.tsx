import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  CircleHelp,
  ClipboardCheck,
  ExternalLink,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import { Link } from "wouter";
import {
  Breadcrumbs,
  External,
  SiteShell,
  safeHttpsHref,
} from "@/components/content-ui";
import {
  plain,
  useSiteData,
  type SiteBootstrapData,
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

const sourceNames: Record<TrainingStepResource["sourceType"], string> = {
  official_irs: "IRS",
  partner: "Partner",
  software: "Software",
  other: "Other source",
};

const stageNames: Record<TrainingStepRecord["stage"], string> = {
  universal: "Universal",
  "role-orientation": "Role orientation",
  "task-learning": "Task learning",
  practice: "Practice",
  "self-check": "Self-check",
  certification: "Certification",
  handoff: "Coordinator handoff",
};

function formatTopic(topic: string) {
  return topic
    .split("-")
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

function isIrsSource(url: string) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "irs.gov" || host.endsWith(".irs.gov");
  } catch {
    return false;
  }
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
            {sourceNames[resource.sourceType]}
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
}: {
  step: TrainingStepRecord;
  number: number;
  complete: boolean;
  onToggle: () => void;
}) {
  return (
    <li className={`training-step${complete ? " is-complete" : ""}`} id={`training-step-${step.id}`}>
      <span className="training-step-number" aria-hidden="true">
        {complete ? <Check size={18} /> : String(number).padStart(2, "0")}
      </span>
      <div className="training-step-content">
        <div className="training-step-meta">
          <span>{stageNames[step.stage]}</span>
          {step.topic && <span>{formatTopic(step.topic)}</span>}
          {step.taxYear && <span>Tax year {step.taxYear}</span>}
        </div>
        <h4>{plain(step.title)}</h4>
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
          <p className="eyebrow">Selected role path</p>
          <h3 id={`role-path-${role.id}`}>{plain(role.title)}</h3>
          <p>{plain(role.duties)}</p>
        </div>
        <span className="training-role-mark" aria-hidden="true"><ClipboardCheck size={20} /></span>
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
      <h4 className="training-subhead">Role and duty requirements</h4>
      {roleSteps.length ? (
        <ol className="training-step-list">
          {roleSteps.map((step, index) => (
            <StepCard
              key={step.id}
              step={step}
              number={index + 1}
              complete={completed.includes(step.id)}
              onToggle={() => onToggleStep(step.id)}
            />
          ))}
        </ol>
      ) : (
        <p className="training-no-steps">No role-specific steps are published for this role yet.</p>
      )}
      <p className="training-coordinator-note">
        <CircleHelp size={17} aria-hidden="true" />
        If a task, scope, or certification requirement is unclear, pause and ask your site coordinator.
      </p>
    </article>
  );
}

function TrainingPageContent({ data }: { data: SiteBootstrapData }) {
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

  const referenceLinks = data.links.filter((link) => {
    const search = `${link.title} ${link.url}`.toLowerCase();
    return (
      isIrsSource(link.url) &&
      /vita|tce|role|publication 5166|pub.? 5166|publication 5451|pub.? 5451/.test(search)
    );
  }).filter((link) => Boolean(safeHttpsHref(link.url)));
  const universalResources = universalSteps.flatMap((step) => step.resources);
  const uniqueUniversalResources = universalResources.filter(
    (resource, index) => universalResources.findIndex((item) => item.id === resource.id) === index,
  );
  const allResourceRecords = allSteps.flatMap((step) => step.resources)
    .concat(data.trainingRoles.flatMap((role) => role.resources));
  const allResources = allResourceRecords.filter(
    (resource, index) => allResourceRecords.findIndex((item) => item.id === resource.id) === index,
  );
  const universalDone = universalSteps.filter((step) => completed.includes(step.id)).length;

  return (
    <SiteShell section="training">
      <div className="training-hero">
        <div className="wrap training-hero-inner">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Learn & Certify" }]} />
          <div className="training-hero-layout">
            <div>
              <p className="eyebrow">Volunteer learning reference · Tax year {data.activeTaxYear}</p>
              <h1>Know your role. Learn the work. Ask when scope is unclear.</h1>
              <p className="lead">
                A role-based reference for VITA and TCE volunteers, built from published IRS,
                partner, and tax-software resources. Use it alongside your site’s current procedures.
              </p>
              <p className="training-year-note">
                Tax year {data.activeTaxYear} is the year income was earned
                {activeSeason
                  ? `; ${activeSeason.filingSeasonYear} is the filing season when returns are prepared and filed.`
                  : "."}
              </p>
            </div>
            <aside className="training-boundary">
              <GraduationCap size={22} aria-hidden="true" />
              <strong>Reference, not certification</strong>
              <p>Roundtable does not prepare returns, schedule appointments, issue certification, or track learner accounts.</p>
            </aside>
          </div>
        </div>
      </div>
      <div className="wrap training-page">
        {!data.trainingReady ? (
          <section className="training-unavailable" role="status" aria-labelledby="training-unavailable-heading">
            <div className="training-unavailable-mark"><BookOpen size={22} aria-hidden="true" /></div>
            <div>
              <p className="eyebrow">Training reference unavailable</p>
              <h2 id="training-unavailable-heading">This section is being updated.</h2>
              <p>
                Current role-based learning data has not been published yet. We are migrating this
                reference; older learning statements are intentionally not shown as current guidance.
                Check the IRS and your site coordinator for current requirements.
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
            <div className="training-info-strip" role="note">
              <span className="training-info-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
              <p><strong>Keep the source in view.</strong> IRS requirements and certification are official only when confirmed through IRS guidance and your site. Partner and software materials support learning; they do not replace IRS requirements.</p>
            </div>

            <section className="training-section" aria-labelledby="universal-heading">
              <div className="training-section-heading">
                <div>
                  <p className="eyebrow">Start here · Applies across roles</p>
                  <h2 id="universal-heading">Universal requirement and shared start</h2>
                  <p>
                    The annual Volunteer Standards of Conduct test and signed Form 13615 apply to
                    every volunteer. Confirming your assigned duties is an orientation step, not an
                    IRS certification; other training depends on the work you are assigned.
                  </p>
                </div>
                {universalSteps.length > 0 && (
                  <span className="training-progress-count">{universalDone} / {universalSteps.length} checked</span>
                )}
              </div>
              {universalSteps.length ? (
                <>
                  <ol className="training-step-list training-universal-list">
                    {universalSteps.map((step, index) => (
                      <StepCard
                        key={step.id}
                        step={step}
                        number={index + 1}
                        complete={completed.includes(step.id)}
                        onToggle={() => toggleStep(step.id)}
                      />
                    ))}
                  </ol>
                  <ResourceList resources={uniqueUniversalResources} className="training-universal-resources" />
                </>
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
                  <h2 id="roles-heading">Which duties will you take on?</h2>
                  <p>Select every role that applies. Paths combine without changing your checklist for other roles.</p>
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
                  <h2 id="paths-heading">Role learning paths</h2>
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
                  <span className="training-empty-mark"><ClipboardCheck size={22} aria-hidden="true" /></span>
                  <div>
                    <h3>Select one or more roles to see duty-specific learning.</h3>
                    <p>Role paths can be combined. Universal requirements remain separate above.</p>
                  </div>
                </div>
              )}
            </section>

            <section className="training-section training-sources" aria-labelledby="sources-heading">
              <div className="training-section-heading">
                <div>
                  <p className="eyebrow">Verify each claim at its source</p>
                  <h2 id="sources-heading">IRS, partner &amp; software references</h2>
                  <p>Resources below come from the published training data. Their source type and tax year are labeled where provided.</p>
                </div>
              </div>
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
              {allResources.length > 0 ? (
                <ResourceList resources={allResources} className="training-all-resources" />
              ) : (
                <div className="training-empty">
                  <p>No role resources have been published here yet. Use current IRS guidance and ask a coordinator when a source or duty is unclear.</p>
                </div>
              )}
              <p className="training-disclaimer">
                A Roundtable checklist is a personal reference only. Marking a step does not represent official IRS training, exam completion, certification, or site authorization.
              </p>
            </section>

            {data.trainingTracks.length > 0 && (
              <section className="training-section training-tracks" aria-labelledby="tracks-heading">
                <div className="training-section-heading">
                  <div>
                    <p className="eyebrow">Official requirements are determined by IRS</p>
                    <h2 id="tracks-heading">Certification reference</h2>
                    <p>Use role guidance and the official IRS training route for the selected tax year. This site does not issue or verify certifications.</p>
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
            <footer className="training-local-note">
              <span><Check size={17} aria-hidden="true" /></span>
              <p>Checklist marks are stored only in this browser for tax year {data.activeTaxYear}. Selecting roles does not save a profile or change progress for another role. No account or learner tracking is created.</p>
            </footer>
          </>
        )}
      </div>
    </SiteShell>
  );
}

export function TrainingPage() {
  const { data, isLoading, error, refetch } = useSiteData();
  if (isLoading && !data) {
    return (
      <SiteShell section="training">
        <div className="wrap training-loading" aria-label="Loading training reference">
          <div className="training-skeleton training-skeleton-title" />
          <div className="training-skeleton" />
          <div className="training-skeleton training-skeleton-card" />
          <div className="training-skeleton training-skeleton-card" />
        </div>
      </SiteShell>
    );
  }
  if (error && !data) {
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
  if (!data) return null;
  return <TrainingPageContent key={data.activeTaxYear} data={data} />;
}
