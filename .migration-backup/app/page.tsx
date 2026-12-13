import { Icon, type IconName } from "@/page-parts/icons";
import { ExternalLink, plainText } from "@/page-parts/inline-text";
import { GuideCard } from "@/page-parts/guide-card";
import { SearchForm } from "@/page-parts/search-form";
import { SitePage } from "@/page-parts/site-page";
import { CorrectionStatusBadge } from "@/page-parts/status-badges";
import { loadPublicSiteContent } from "@/site-content/load-site-content";
import { CURRENT_TAX_YEAR, ROUNDTABLE_DISCUSSION_URL, SECTION_NAMES } from "@/site-settings/site-settings";
import { TOPIC_AREAS } from "@/topic-areas/topic-areas";

const QUICK_TASKS: { label: string; href: string; icon: IconName }[] = [
  { label: "Check if we can prepare this return", href: "/guides/?topic=virtual-diy-and-scope&year=all", icon: "check-circle" },
  { label: `Look up a ${CURRENT_TAX_YEAR} number`, href: "/guides/qualifying-relative-gross-income-test/", icon: "calculator" },
  { label: "Fix an e-file reject", href: "/guides/?topic=software-and-efile&year=all", icon: "wrench" },
  { label: "Check if a Pub page is wrong", href: "/errata/", icon: "document" },
  { label: "Handle an IRS letter or transcript", href: "/guides/?topic=notices-transcripts-and-litc&year=all", icon: "mail" },
  { label: "Help a client get an ITIN", href: "/guides/?topic=itin-caa-and-immigrant-support&year=all", icon: "id-card" },
  { label: "Study for the cert exam", href: "/guides/?starter=Cert+exam+and+guide+updates&year=all", icon: "graduation-cap" },
  { label: "Find a form or desk aid", href: "/files/", icon: "folder" },
];

export default async function HomePage() {
  const content = await loadPublicSiteContent();
  const newestGuides = [...content.guides].sort((a, b) => b.lastReviewedOn.localeCompare(a.lastReviewedOn)).slice(0, 4);
  const newestCorrections = content.corrections.slice(0, 5);

  return (
    <SitePage section="home" contentAsOf={content.contentAsOf}>
      <div className="hero">
        <div className="wrap">
          <p className="hero-badge">
            <span className="badge b-blue">{CURRENT_TAX_YEAR} returns</span>
          </p>
          <h1>Find the answer for the return in front of you</h1>
          <p className="lead">
            Short how-to guides from IRS sources, corrections to IRS training pubs, and forms and desk aids for your VITA or TCE site.
          </p>
          <SearchForm inputId="home-search" label="Search the site" large />
          <h2 className="tasks-h" id="tasks-heading">
            What do you need to do right now?
          </h2>
          <ul className="tasks" aria-labelledby="tasks-heading">
            {QUICK_TASKS.map((task) => (
              <li key={task.label}>
                <a className="task" href={task.href}>
                  <span className="task-ic">
                    <Icon name={task.icon} />
                  </span>
                  <span>{task.label}</span>
                  <Icon name="chevron" className="ic chev" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="wrap section">
        <h2>Browse by topic</h2>
        <div className="grid grid-topics">
          {TOPIC_AREAS.map((topic) => {
            const guideCount = content.guides.filter((guide) => guide.topicArea === topic.id).length;
            return (
              <div className="card topic" key={topic.id}>
                <span className="t-ic">
                  <Icon name={topic.icon} />
                </span>
                <h3>
                  <a href={`/guides/?topic=${topic.id}&year=all`}>{topic.name}</a>
                </h3>
                <p>{topic.description}</p>
                <p className="count">{describeGuideCount(guideCount)}</p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="wrap section">
        <div className="head-row">
          <h2>Newest {SECTION_NAMES.guides.toLowerCase()}</h2>
          <a href="/guides/">See all {SECTION_NAMES.guides.toLowerCase()}</a>
        </div>
        {newestGuides.length > 0 ? (
          <ul className="glist glist-2">
            {newestGuides.map((guide) => (
              <GuideCard guide={guide} key={guide.slug} />
            ))}
          </ul>
        ) : (
          <p>No guides are published yet. Ask other volunteers on Groups.io while the first ones are written.</p>
        )}
      </div>

      <div className="wrap section">
        <div className="split">
          <div className="card">
            <div className="head-row">
              <h2>Latest {SECTION_NAMES.corrections}</h2>
              <a href="/errata/">See all {SECTION_NAMES.corrections}</a>
            </div>
            {newestCorrections.length > 0 ? (
              <ul className="ulist">
                {newestCorrections.map((correction) => (
                  <li key={correction.id}>
                    <span>
                      <span className="mono">{correction.publication}</span> {correction.page}: {plainText(correction.whatIsWrong)}
                    </span>
                    <CorrectionStatusBadge status={correction.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p>No Pub corrections are verified yet. If a page in an IRS training pub looks wrong, <a href="/errata/#report-correction">report it</a>.</p>
            )}
          </div>
          <div className="card howto">
            <h2>Where the answers come from</h2>
            <ul>
              <li>Each guide is written from IRS sources and links to them.</li>
              <li>Nothing from the Groups.io list is posted: no messages and no names.</li>
              <li>A moderator checks each Pub correction against the IRS source before marking it Verified.</li>
            </ul>
          </div>
        </div>
        <p className="ask">
          <Icon name="chat" />
          <span>Can&apos;t find your answer?</span> <ExternalLink href={ROUNDTABLE_DISCUSSION_URL}>Ask other volunteers on Groups.io</ExternalLink>
        </p>
      </div>
    </SitePage>
  );
}

function describeGuideCount(count: number): string {
  if (count === 0) return "No guides yet";
  return `${count} ${count === 1 ? "guide" : "guides"}`;
}
