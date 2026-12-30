import { useEffect, useState, type ReactNode } from "react";
import { Printer } from "lucide-react";
import { Link, useRoute } from "wouter";
import {
  Badge,
  Breadcrumbs,
  External,
  PrepReferenceSubnav,
  safeHttpsHref,
  SiteShell,
} from "@/components/content-ui";
import {
  formatApiError,
  formatDate,
  useHandouts,
  type HandoutRecord,
  type HandoutSection,
} from "@/lib/site-data";
import {
  filterHandoutSectionsByLanguage,
  hasSeparateSpanishSection,
  isBilingualHeading,
  sectionLanguage,
  splitBilingualText,
  splitTitleSpanishToken,
  type HandoutLanguageFilter,
} from "@/tools/handout-lang";
import { NotFoundPage } from "@/pages/not-found-page";

const AUDIENCE_LABELS: Record<HandoutRecord["audience"], string> = {
  client: "Give to client",
  letter: "Letter to client",
  site: "For the tax site",
};

function HandoutsGate({ children }: { children: (handouts: HandoutRecord[]) => ReactNode }) {
  const { data, error, refetch } = useHandouts();
  if (data) return <>{children(data.handouts)}</>;

  const apiError = error ? formatApiError(error) : null;
  return (
    <SiteShell section="guides">
      <div className="wrap page">
        {apiError ? (
          <>
            <div className="alert alert-warn" role="alert" data-testid="status-handouts-error">
              <strong>{apiError.title}.</strong> {apiError.message}
            </div>
            <p className="stack-gap">
              <button type="button" className="btn btn-outline" onClick={() => void refetch()}>
                Retry
              </button>
            </p>
          </>
        ) : (
          <div className="card" role="status" aria-live="polite">
            <p>Loading handouts…</p>
          </div>
        )}
      </div>
    </SiteShell>
  );
}

export function HandoutsPage() {
  const [audience, setAudience] = useState<HandoutRecord["audience"] | "">("");
  return (
    <HandoutsGate>
      {(handouts) => {
        const audiences = (Object.keys(AUDIENCE_LABELS) as HandoutRecord["audience"][]).filter((key) =>
          handouts.some((handout) => handout.audience === key),
        );
        const shown = audience ? handouts.filter((handout) => handout.audience === audience) : handouts;
        return (
          <SiteShell section="guides">
            <section className="section-intro">
              <div className="wrap">
                <Breadcrumbs
                  trail={[
                    { label: "Home", href: "/" },
                    { label: "Tax prep reference", href: "/guides/" },
                    { label: "Handouts" },
                  ]}
                />
                <PrepReferenceSubnav active="handouts" />
                <h1>Handouts</h1>
                <p className="lead">
                  One-page sheets to print, for clients and for the tax site. Fill in any blanks by hand
                  after printing.
                </p>
              </div>
            </section>
            <div className="wrap page section-body">
              {handouts.length === 0 ? (
                <div className="empty-panel" role="status">
                  <h2>No handouts are published yet</h2>
                </div>
              ) : (
                <>
                  {audiences.length > 1 && (
                    <div role="group" aria-labelledby="handout-filter-label">
                      <p className="label" id="handout-filter-label">Show handouts</p>
                      <ul className="chips">
                        <li>
                          <button
                            type="button"
                            className="chip"
                            aria-pressed={audience === ""}
                            onClick={() => setAudience("")}
                            data-testid="button-handout-filter-all"
                          >
                            All
                          </button>
                        </li>
                        {audiences.map((key) => (
                          <li key={key}>
                            <button
                              type="button"
                              className="chip"
                              aria-pressed={audience === key}
                              onClick={() => setAudience(audience === key ? "" : key)}
                              data-testid={`button-handout-filter-${key}`}
                            >
                              {AUDIENCE_LABELS[key]}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="small muted" role="status" aria-live="polite">
                    Showing {shown.length} of {handouts.length} handouts
                  </p>
                  <ul className="handout-grid">
                    {shown.map((handout) => (
                      <li className="card" key={handout.id} data-testid={`card-handout-${handout.id}`}>
                        <Badge tone="b-gray">{AUDIENCE_LABELS[handout.audience]}</Badge>
                        <h2>
                          <Link href={`/handouts/${handout.id}/`}>{handout.title}</Link>
                        </h2>
                        <p>{handout.summary}</p>
                        <p className="small muted">Reviewed {formatDate(handout.reviewedOn)}</p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </SiteShell>
        );
      }}
    </HandoutsGate>
  );
}

function renderBilingual(text: string) {
  const parts = splitBilingualText(text);
  if (!parts) return text;
  return (
    <>
      {parts.en} / <span lang="es">{parts.es}</span>
    </>
  );
}

function SectionBody({ section, bilingual = false }: { section: HandoutSection; bilingual?: boolean }) {
  const formatItem = (item: string) => (bilingual ? renderBilingual(item) : item);
  switch (section.kind) {
    case "table":
      return (
        <table aria-label={section.heading || undefined}>
          <thead>
            <tr>
              {section.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {section.rows.map(([first, ...rest]) => (
              <tr key={first}>
                <th scope="row">{first}</th>
                {rest.map((cell, index) => (
                  <td key={index}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "steps":
      return (
        <ol>
          {section.items.map((item) => (
            <li key={item}>{formatItem(item)}</li>
          ))}
        </ol>
      );
    case "fields":
      return (
        <div className="handout-fields">
          {section.items.map((item) => (
            <p key={item}>
              <span>{formatItem(item)}:</span>
              <span className="handout-line" aria-hidden="true" />
            </p>
          ))}
        </div>
      );
    case "checklist":
    case "bullets":
      return (
        <ul className={section.kind === "checklist" ? "handout-checks" : undefined}>
          {section.items.map((item) => (
            <li key={item}>{formatItem(item)}</li>
          ))}
        </ul>
      );
  }
}

const HANDOUT_LANGUAGE_OPTIONS: ReadonlyArray<{
  id: HandoutLanguageFilter;
  label: ReactNode;
  testId: string;
}> = [
  {
    id: "both",
    label: (
      <>
        Both (English + <span lang="es">Español</span>)
      </>
    ),
    testId: "button-handout-lang-both",
  },
  { id: "en", label: "English only", testId: "button-handout-lang-en" },
  {
    id: "es",
    label: (
      <>
        <span lang="es">Español</span> only
      </>
    ),
    testId: "button-handout-lang-es",
  },
];

export function HandoutPage() {
  const [, params] = useRoute("/handouts/:id/");
  const [langFilter, setLangFilter] = useState<HandoutLanguageFilter>("both");

  useEffect(() => {
    setLangFilter("both");
  }, [params?.id]);

  return (
    <HandoutsGate>
      {(handouts) => {
        const handout = handouts.find((item) => item.id === params?.id);
        if (!handout) return <NotFoundPage />;
        const titleParts = splitTitleSpanishToken(handout.title);
        const showLangToggle = hasSeparateSpanishSection(handout.sections);
        const visibleSections = filterHandoutSectionsByLanguage(handout.sections, langFilter);
        return (
          <SiteShell section="guides" handouts={handouts}>
            <div className="wrap">
              <div className="print-ctl">
                <p>
                  <Link href="/handouts/">Back to handouts</Link>
                </p>
                {handout.volunteerNote && (
                  <div className="alert" data-testid="text-volunteer-note">
                    <strong>For the volunteer (does not print):</strong> {handout.volunteerNote}
                  </div>
                )}
                {showLangToggle && (
                  <div className="handout-lang-toggle" role="group" aria-label="Print language">
                    <span className="label">Print language:</span>
                    {HANDOUT_LANGUAGE_OPTIONS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        className="chip"
                        aria-pressed={langFilter === option.id}
                        onClick={() => setLangFilter(option.id)}
                        data-testid={option.testId}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  data-testid="button-print-handout"
                  className="btn"
                  onClick={() => window.print()}
                >
                  <Printer size={17} aria-hidden="true" /> Print or save as PDF
                </button>
              </div>
              <article className="sheet handout-sheet">
                <h1>
                  {titleParts ? (
                    <>
                      {titleParts.before}
                      <span lang="es">{titleParts.es}</span>
                      {titleParts.after}
                    </>
                  ) : (
                    handout.title
                  )}
                </h1>
                {handout.intro && <p className="handout-intro">{handout.intro}</p>}
                {visibleSections.map((section, index) => {
                  const lang = sectionLanguage(section.heading);
                  const bilingual = !lang && isBilingualHeading(section.heading);
                  return (
                    <section key={`${langFilter}-${index}`} lang={lang}>
                      {section.heading && (
                        <h2>{bilingual ? renderBilingual(section.heading) : section.heading}</h2>
                      )}
                      <SectionBody section={section} bilingual={bilingual} />
                    </section>
                  );
                })}
                <div className="sh-foot">
                  <p>
                    General information from community tax volunteers. Not an official IRS page.
                    Reviewed {formatDate(handout.reviewedOn)}.
                  </p>
                  {handout.audience !== "letter" && (
                    <p>
                      Sources:{" "}
                      {handout.sources.map((source) => source.label).join("; ")}
                    </p>
                  )}
                </div>
              </article>
              <section className="print-ctl">
                <h2>Sources</h2>
                <ul>
                  {handout.sources
                    .filter((source) => safeHttpsHref(source.url))
                    .map((source) => (
                      <li key={source.url}>
                        <External href={source.url}>{source.label}</External>
                      </li>
                    ))}
                </ul>
              </section>
            </div>
          </SiteShell>
        );
      }}
    </HandoutsGate>
  );
}
