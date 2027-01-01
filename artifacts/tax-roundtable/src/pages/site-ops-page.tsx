import { useState } from "react";
import { Link } from "wouter";
import { GraduationCap, RotateCcw, Search } from "lucide-react";
import { WorkstationPrivacyCheck } from "@/components/workstation-privacy-check";
import {
  Breadcrumbs,
  External,
  GuideCard,
  PrepReferenceSubnav,
  safeHttpsHref,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { formatDate, plain, type SiteShellData } from "@/lib/site-data";

const SITE_READINESS_ITEMS = [
  { id: "qsr-certs", label: "Confirm every volunteer's Form 13615 and certification level before their first shift" },
  { id: "qsr-intake", label: "Set up Form 13614-C intake packets and a separate quality-review step for every return" },
  { id: "qsr-privacy", label: "Do the laptop privacy check below" },
  { id: "qsr-ids", label: "Check the site ID number (SIDN), EFIN and TaxSlayer settings before you e-file a real return" },
  { id: "qsr-signage", label: "Put up Publication 4053 and the taxpayer rights sign. Have Form 14446 ready if you offer virtual or drop-off help" },
] as const;

function SiteOpsPageContent({ data }: { data: SiteShellData }) {
  const [guideFilter, setGuideFilter] = useState("");
  const [checkedOps, setCheckedOps] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem("roundtable_site_ops_checks");
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  function toggleOpsCheck(id: string) {
    setCheckedOps((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem("roundtable_site_ops_checks", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function resetOpsChecks() {
    setCheckedOps({});
    try {
      window.localStorage.removeItem("roundtable_site_ops_checks");
    } catch {
      // ignore
    }
  }

  const readyCount = SITE_READINESS_ITEMS.filter((item) => Boolean(checkedOps[item.id])).length;
  const siteOpsTopics = data.topics.filter(
    (topic) => topic.section === "site_ops" || topic.section === "both",
  );
  const coordinatorLinks = data.links.filter(
    (link) =>
      (link.kind === "starter-link" || link.topic === "site-operations") &&
      Boolean(safeHttpsHref(link.url)),
  );
  const uniqueCoordinatorLinks = coordinatorLinks.filter(
    (link, idx) => coordinatorLinks.findIndex((item) => item.id === link.id) === idx,
  );
  const q = guideFilter.trim().toLowerCase();

  return (
    <SiteShell section="site-ops">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Site operations" }]} />
                    <h1>Site operations</h1>
          <p className="lead">
            For site coordinators: checklists to open a site, IRS quality requirements, grants and
            guides.
          </p>
        </div>
      </section>
      <div className="wrap page section-body">
        <section className="card stack" aria-labelledby="site-readiness-heading">
          <div className="head-row">
            <div>
              <h2 id="site-readiness-heading">Before you open the site</h2>
              <p className="small muted" style={{ margin: "4px 0 0" }}>
                {readyCount} of {SITE_READINESS_ITEMS.length} checked · Saved in this browser only
              </p>
            </div>
            <div className="figures-row-actions">
              <a className="btn btn-outline" href="#laptop-privacy">
                Go to laptop privacy check
              </a>
              {readyCount > 0 && (
                <button type="button" className="figures-action-btn" onClick={resetOpsChecks}>
                  <RotateCcw size={14} aria-hidden="true" /> Reset
                </button>
              )}
            </div>
          </div>
          <ul className="reject-checklist" style={{ marginTop: 12 }}>
            {SITE_READINESS_ITEMS.map((item) => {
              const checked = Boolean(checkedOps[item.id]);
              return (
                <li key={item.id} className={checked ? "is-checked" : undefined}>
                  <label>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOpsCheck(item.id)}
                    />
                    <span>{item.label}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        <WorkstationPrivacyCheck />

        <div className="grid grid-2 files-top">
          <section className="card">
            <h2>Coordinator and program links</h2>
            {uniqueCoordinatorLinks.length > 0 ? (
              <ul className="plain">
                {uniqueCoordinatorLinks.map((item) => (
                  <li key={item.id}>
                    <External href={item.url}>{plain(item.title)}</External>
                    {item.description && (
                      <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>
                        {item.description}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No coordinator or program links are currently listed.</p>
            )}
          </section>
          <section className="card">
            <h2>Related volunteer areas</h2>
            <ul className="plain">
              <li>
                <Link href="/tools/?tab=pre-queue-guard">Before e-filing check (EFIN &amp; Form 8879)</Link>
                <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>
                  Verify active EFIN, paid-preparer PTIN, refund account ownership, and Form 8879
                  re-signing before releasing returns.
                </p>
              </li>
              <li>
                <Link href="/training/">Training — site coordinator path</Link>
                <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>
                  Review the coordinator learning path, shared volunteer requirements, and IRS
                  certification links.
                </p>
              </li>
              <li>
                <Link href="/calendar/">IRS dates and training events</Link>
                <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>
                  Check federal tax dates or submit a training session for moderator review.
                </p>
              </li>
              <li>
                <Link href="/guides/">Tax prep reference</Link>
                <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>
                  Switch to return-preparation guides, IRS forms, and publication corrections.
                </p>
              </li>
            </ul>
          </section>
        </div>

        <div className="figures-toolbar" style={{ marginTop: 24 }}>
          <div className="search-field figures-search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              className="input"
              placeholder="Filter site operations guides"
              aria-label="Filter site operations guides"
              value={guideFilter}
              onChange={(event) => setGuideFilter(event.target.value)}
            />
          </div>
          {guideFilter && (
            <button type="button" className="btn btn-outline" onClick={() => setGuideFilter("")}>
              Clear filter
            </button>
          )}
        </div>

        {siteOpsTopics.map((topic) => {
          const guides = data.guides.filter(
            (guide) =>
              guide.topicArea === topic.id &&
              (!q ||
                guide.title.toLowerCase().includes(q) ||
                guide.summary.toLowerCase().includes(q)),
          );
          if (q && guides.length === 0) return null;
          return (
            <section className="section" id={topic.id} key={topic.id}>
              <h2>{topic.name}</h2>
              <p className="muted">{topic.description}</p>
              {guides.length > 0 ? (
                <ul className="glist glist-2">
                  {guides.map((guide) => (
                    <GuideCard key={guide.slug} guide={guide} />
                  ))}
                </ul>
              ) : (
                <p className="muted">No published guides in this area yet.</p>
              )}
            </section>
          );
        })}
      </div>
    </SiteShell>
  );
}

export function SiteOpsPage() {
  return (
    <SiteDataGate section="site-ops">{(data) => <SiteOpsPageContent data={data} />}</SiteDataGate>
  );
}
