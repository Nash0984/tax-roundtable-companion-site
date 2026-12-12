import { Icon, type IconName } from "@/page-parts/icons";
import { ExternalLink, plainText } from "@/page-parts/inline-text";
import { GuideCard } from "@/page-parts/guide-card";
import { SearchForm } from "@/page-parts/search-form";
import { SitePage } from "@/page-parts/site-page";
import { CorrectionStatusBadge } from "@/page-parts/status-badges";
import { loadPublicSiteContent } from "@/site-content/load-site-content";
import { CURRENT_TAX_YEAR, ROUNDTABLE_DISCUSSION_URL } from "@/site-settings/site-settings";
import { TOPIC_AREAS } from "@/topic-areas/topic-areas";

const QUICK_TASKS: { label: string; href: string; icon: IconName }[] = [
  { label: "Check if a return is in scope", href: "/guides/?topic=virtual-diy-and-scope", icon: "check-circle" },
  { label: `Look up a ${CURRENT_TAX_YEAR} number`, href: "/guides/qualifying-relative-gross-income-test/", icon: "calculator" },
  { label: "Fix an e-file reject", href: "/guides/?topic=software-and-efile", icon: "wrench" },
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
          <h1>Answers for volunteer tax preparers</h1>
          <p className="lead">
            Find a how-to guide, a fix for an IRS training publication, or a file for your VITA or TCE site. Every guide links to its IRS
            source.
          </p>
          <SearchForm inputId="home-search" label="Search guides, updates and files" large />
          <h2 className="tasks-h" id="tasks-heading">
            What do you need right now?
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
          <h2>New topic guides</h2>
          <a href="/guides/">All topic guides</a>
        </div>
        {newestGuides.length > 0 ? (
          <ul className="glist glist-2">
            {newestGuides.map((guide) => (
              <GuideCard guide={guide} key={guide.slug} />
            ))}
          </ul>
        ) : (
          <p>No topic guides are published yet.</p>
        )}
      </div>

      <div className="wrap section">
        <div className="split">
          <div className="card">
            <div className="head-row">
              <h2>New guide updates</h2>
              <a href="/errata/">All guide updates</a>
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
              <p>No guide updates yet.</p>
            )}
          </div>
          <div className="card howto">
            <h2>How this site works</h2>
            <ul>
              <li>Guides are written from IRS sources. They are not copied from list messages.</li>
              <li>The site posts no names and no messages from the list.</li>
              <li>A moderator checks each correction against the IRS source before marking it Verified.</li>
            </ul>
          </div>
        </div>
        <p className="ask">
          <Icon name="chat" />
          <span>Have a question no guide answers?</span> <ExternalLink href={ROUNDTABLE_DISCUSSION_URL}>Ask on Groups.io</ExternalLink>
        </p>
      </div>
    </SitePage>
  );
}

function describeGuideCount(count: number): string {
  if (count === 0) return "No guides yet";
  return `${count} published ${count === 1 ? "guide" : "guides"}`;
}
