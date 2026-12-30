import { Link, useRoute } from "wouter";
import { Printer } from "lucide-react";
import { NotFoundPage } from "@/pages/not-found-page";
import {
  Breadcrumbs,
  SiteDataGate,
  SiteShell,
  Status,
} from "@/components/content-ui";
import {
  formatApiError,
  formatDate,
  plain,
  useGuide,
  type SiteShellData,
} from "@/lib/site-data";
import type { GuideSection } from "@/site-content/site-content-types";

export function PrintGuideSections({ sections }: { sections: GuideSection[] }) {
  return (
    <>
      {sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.blocks.map((block, index) =>
            block.kind === "paragraph" ? (
              <p key={index}>{plain(block.text)}</p>
            ) : block.kind === "steps" ? (
              <ol key={index}>
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{plain(item)}</li>
                ))}
              </ol>
            ) : block.kind === "bullets" ? (
              <ul className="content-bullets" key={index}>
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{plain(item)}</li>
                ))}
              </ul>
            ) : (
              <table className="limits" key={index} aria-label={section.heading}>
                <thead>
                  <tr>
                    {block.columns.map((column, colIdx) => (
                      <th key={colIdx} scope="col">{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIdx) => (
                    <tr key={rowIdx}>
                      {row.map((cell, cellIdx) => (
                        <td key={cellIdx}>{plain(cell)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ),
          )}
        </section>
      ))}
    </>
  );
}

function PrintGuidePageContent({
  data,
  guideQuery,
  slug,
}: {
  data: SiteShellData;
  guideQuery: ReturnType<typeof useGuide>;
  slug: string | undefined;
}) {
  const summary = data.guides.find((item) => item.slug === slug);
  if (!summary) return <NotFoundPage />;
  if (!guideQuery.data) {
    const apiError = guideQuery.error ? formatApiError(guideQuery.error, "general") : null;
    return (
      <SiteShell section="guides">
        <div className="wrap page">
          {apiError ? (
            <>
              <div className="alert alert-warn" role="alert" data-testid="status-print-guide-error">
                <strong>{apiError.title}.</strong> {apiError.message}
              </div>
              <p className="stack-gap">
                <button type="button" className="btn btn-outline" onClick={() => void guideQuery.refetch()}>
                  Retry
                </button>
              </p>
            </>
          ) : (
            <div className="card" role="status" aria-live="polite">
              <p>Loading printable guide…</p>
            </div>
          )}
        </div>
      </SiteShell>
    );
  }
  const guide = guideQuery.data.guide;

  const siteTitle = data.settings.site_title || "";
  const footerDisclaimer = data.settings.footer_disclaimer || "";

  return (
    <SiteShell section="guides">
      <div className="wrap">
        <div className="print-ctl">
          <p>
            <Link href={`/guides/${guide.slug}/`}>Back to guide</Link>
          </p>
          <p className="muted">
            To save as PDF, use your browser&apos;s Print or Share menu. This page is sized for US
            Letter paper.
          </p>
          <button
            type="button"
            data-testid="button-print"
            className="btn btn-outline"
            onClick={() => window.print()}
          >
            <Printer size={17} /> Print
          </button>
        </div>
        <article className="sheet">
          <div className="sh-top">
            <span>{siteTitle} | Topic guide</span>
            <span>Data as of {formatDate(data.contentAsOf)}</span>
          </div>
          <h1>{guide.title}</h1>
          <p>
            Tax year {guide.taxYear} returns | Last reviewed {formatDate(guide.lastReviewedOn)}
          </p>
          <div className="callout">
            <p>
              <strong>Short answer:</strong> {plain(guide.shortAnswer)}
            </p>
            <p>
              <strong>Scope:</strong> {plain(guide.scope)}
            </p>
            <p>
              <strong>Source:</strong> {plain(guide.sourceLine)}
            </p>
            <p>
              <strong>At your site:</strong> {plain(guide.atYourSite)}
            </p>
          </div>
          <PrintGuideSections sections={guide.sections} />
          <h2>Primary sources</h2>
          <ul className="steps">
            {guide.sources.map((source) => (
              <li key={source.url}>
                {source.label}: <span className="url">{source.url}</span>
              </li>
            ))}
          </ul>
          <div className="sh-foot">{footerDisclaimer}</div>
        </article>
      </div>
    </SiteShell>
  );
}

export function PrintGuidePage() {
  const [, params] = useRoute("/guides/:slug/print/");
  const guideQuery = useGuide(params?.slug);
  return (
    <SiteDataGate section="guides">
      {(data) => <PrintGuidePageContent data={data} guideQuery={guideQuery} slug={params?.slug} />}
    </SiteDataGate>
  );
}
