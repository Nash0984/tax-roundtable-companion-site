import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GuideCard, guideSearchText } from "@/page-parts/guide-card";
import { Icon } from "@/page-parts/icons";
import { plainText } from "@/page-parts/inline-text";
import { SearchForm } from "@/page-parts/search-form";
import { Breadcrumbs, SitePage } from "@/page-parts/site-page";
import { CorrectionStatusBadge, FileTagBadge } from "@/page-parts/status-badges";
import { readPageQuery, type PageSearchParams } from "@/page-requests/read-page-query";
import { TAXPAYER_ID_SEARCH_MESSAGE, looksLikeTaxpayerIdNumber } from "@/privacy/find-taxpayer-id-numbers";
import { textMatchesQuery } from "@/search/site-search";
import { loadPublicSiteContent } from "@/site-content/load-site-content";
import { CURRENT_TAX_YEAR, SECTION_NAMES, STARTER_SET_LABELS, STARTER_SETS } from "@/site-settings/site-settings";

export const metadata: Metadata = { title: "Search" };

// Search covers published guides, Pub corrections and files.
// A query that looks like an SSN, ITIN or EIN is refused here too, not only in the browser,
// and it is never shown back on the page.

export default async function SearchPage({ searchParams }: { searchParams: PageSearchParams }) {
  const [content, query] = await Promise.all([loadPublicSiteContent(), readPageQuery(searchParams)]);
  const rawQuery = (query.get("q") ?? "").trim();
  // Send the reader to an address without the number, so the page never carries it.
  if (looksLikeTaxpayerIdNumber(rawQuery)) redirect("/search/?blocked=taxpayer-id");
  const blocked = query.get("blocked") === "taxpayer-id";
  const searchText = rawQuery;
  const year = query.get("year") === "all" ? "all" : String(CURRENT_TAX_YEAR);

  const guideMatches = (slug: string) => {
    const guide = content.guides.find((candidate) => candidate.slug === slug);
    return Boolean(guide && searchText && (year === "all" || String(guide.taxYear) === year) && textMatchesQuery(guideSearchText(guide), searchText));
  };
  const correctionText = (id: string) => {
    const correction = content.corrections.find((candidate) => candidate.id === id);
    return correction ? plainText(`${correction.publication} ${correction.page} ${correction.alsoAffects} ${correction.whatIsWrong} ${correction.whatToDoInstead}`) : "";
  };
  const fileText = (title: string, tag: string, note: string) => `${title} ${tag} ${note}`;

  const guideHits = content.guides.filter((guide) => guideMatches(guide.slug)).length;
  const correctionHits = searchText ? content.corrections.filter((correction) => textMatchesQuery(correctionText(correction.id), searchText)).length : 0;
  const fileHits = searchText ? content.files.filter((file) => textMatchesQuery(fileText(file.title, file.tag, file.note), searchText)).length : 0;
  let state: "empty" | "results" | "none" = "none";
  if (!searchText) state = "empty";
  else if (guideHits + correctionHits + fileHits > 0) state = "results";
  const yearsLabel = year === "all" ? `${CURRENT_TAX_YEAR} or ${CURRENT_TAX_YEAR - 1} returns` : `${CURRENT_TAX_YEAR} returns`;

  return (
    <SitePage section="none" contentAsOf={content.contentAsOf}>
      <div className="wrap page" data-search-page="" data-default-year={CURRENT_TAX_YEAR}>
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Search" }]} />

        <div data-search-state="empty" hidden={state !== "empty"}>
          <h1>Search the site</h1>
          <div className="card stack-gap">
            <SearchForm inputId="search-empty" label="Search" errorMessage={blocked ? TAXPAYER_ID_SEARCH_MESSAGE : ""} />
          </div>
        </div>

        <div data-search-state="results" hidden={state !== "results"}>
          <h1>Search results</h1>
          <div className="alert alert-info">
            <p>
              Results for <strong data-search-query="">{searchText}</strong>, <span data-search-years="">{yearsLabel}</span>.
            </p>
          </div>
          <div className="results">
            <section data-search-group="guides" hidden={guideHits === 0} aria-labelledby="search-guides-heading">
              <h2 id="search-guides-heading">{SECTION_NAMES.guides}</h2>
              <ul className="glist">
                {content.guides.map((guide) => (
                  <GuideCard guide={guide} hidden={!guideMatches(guide.slug)} key={guide.slug} />
                ))}
              </ul>
            </section>
            <section data-search-group="corrections" hidden={correctionHits === 0} aria-labelledby="search-corrections-heading">
              <h2 id="search-corrections-heading">{SECTION_NAMES.corrections}</h2>
              <div className="card">
                <ul className="ulist">
                  {content.corrections.map((correction) => (
                    <li
                      key={correction.id}
                      data-search-item=""
                      data-search-text={correctionText(correction.id)}
                      hidden={!searchText || !textMatchesQuery(correctionText(correction.id), searchText)}
                    >
                      <span>
                        <a href="/errata/">
                          <span className="mono">{correction.publication}</span> {correction.page}
                        </a>
                        : {plainText(correction.whatIsWrong)}
                      </span>
                      <CorrectionStatusBadge status={correction.status} />
                    </li>
                  ))}
                </ul>
              </div>
            </section>
            <section data-search-group="files" hidden={fileHits === 0} aria-labelledby="search-files-heading">
              <h2 id="search-files-heading">{SECTION_NAMES.files}</h2>
              <ul className="flist">
                {content.files.map((file) => (
                  <li
                    className="fitem"
                    key={file.id}
                    data-search-item=""
                    data-search-text={fileText(file.title, file.tag, file.note)}
                    hidden={!searchText || !textMatchesQuery(fileText(file.title, file.tag, file.note), searchText)}
                  >
                    <span className="f-ic">
                      <Icon name="document" />
                    </span>
                    <div className="f-body">
                      <h3>
                        <a href="/files/">{file.title}</a>
                      </h3>
                      {file.note ? <p>{file.note}</p> : null}
                    </div>
                    <FileTagBadge tag={file.tag} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="card stack-gap">
            <SearchForm inputId="search-again" label="Search again" defaultValue={searchText} />
          </div>
        </div>

        <div data-search-state="none" hidden={state !== "none"}>
          <h1>
            Nothing found for <span data-search-query="">‘{searchText}’</span> in <span data-search-years="">{yearsLabel}</span>.
          </h1>
          <p className="lead">Try a form number, a Pub page such as C-3, or a reject code such as IND-181-01. Or use one of the options below.</p>
          <div className="btn-row">
            <a className="btn" href={`/search/?q=${encodeURIComponent(searchText)}&year=all`} data-include-prior-year="" hidden={year === "all"}>
              Include {CURRENT_TAX_YEAR - 1} returns
            </a>
            <a className="btn btn-outline" href="/errata/">
              Check Pub corrections
            </a>
          </div>
          <h2>Start from your situation</h2>
          <ul className="chips">
            {STARTER_SETS.map((starterSet) => (
              <li key={starterSet}>
                <a className="chip" href={`/guides/?starter=${encodeURIComponent(starterSet)}&year=all`}>
                  {STARTER_SET_LABELS[starterSet]}
                </a>
              </li>
            ))}
          </ul>
          <div className="card stack-gap">
            <SearchForm inputId="search-none" label="Search again" defaultValue={searchText} />
          </div>
        </div>
      </div>
    </SitePage>
  );
}
