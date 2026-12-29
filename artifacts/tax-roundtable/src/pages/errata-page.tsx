import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearch } from "wouter";
import { RotateCcw } from "lucide-react";
import {
  Breadcrumbs,
  CollapsibleNotice,
  External,
  InlineText,
  PrepReferenceSubnav,
  SiteDataGate,
  SiteShell,
  Status,
} from "@/components/content-ui";
import {
  formatApiError,
  formatDate,
  submitErrataReport,
  type SiteShellData,
} from "@/lib/site-data";
import {
  containsPersonalDetails,
  TAXPAYER_ID_FORM_MESSAGE,
} from "@/privacy/find-taxpayer-id-numbers";

function ErrataPageContent({ data }: { data: SiteShellData }) {
  const searchStr = useSearch();
  const [publication, setPublication] = useState("");
  const [page, setPage] = useState("");
  const [what, setWhat] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    title?: string;
    message: string;
    code?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(searchStr);
    const pubParam = sp.get("pub")?.trim() ?? "";
    const pageParam = sp.get("page")?.trim() ?? "";
    const noteParam = sp.get("note")?.trim() ?? "";
    const sourceParam = sp.get("source")?.trim() ?? "";
    if (pubParam || pageParam || noteParam || sourceParam) {
      if (pubParam) setPublication(pubParam.slice(0, 120));
      if (pageParam) setPage(pageParam.slice(0, 40));
      if (noteParam) setWhat(noteParam.slice(0, 1500));
      if (sourceParam && sourceParam.startsWith("https://")) {
        setSourceUrl(sourceParam.slice(0, 500));
      }
      const el = document.getElementById("report-correction");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [searchStr]);

  const corrections = data.corrections.filter((item) => item.showOnSite);
  const verifiedCount = corrections.filter((item) => item.status === "Verified").length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (containsPersonalDetails(`${publication} ${page} ${what} ${sourceUrl}`)) {
      setNotice({
        kind: "error",
        title: "Submission blocked for taxpayer privacy",
        message: TAXPAYER_ID_FORM_MESSAGE,
        code: "PII_BLOCKED",
      });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      const result = await submitErrataReport({
        publication,
        page,
        whatIsWrong: what,
        primarySourceUrl: sourceUrl,
      });
      setNotice({
        kind: "success",
        title: "Report saved",
        message: result.message,
      });
      setPublication("");
      setPage("");
      setWhat("");
      setSourceUrl("");
    } catch (err) {
      const apiError = formatApiError(err, "errata");
      setNotice({
        kind: "error",
        title: apiError.title,
        message: apiError.message,
        code: apiError.code,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SiteShell section="guides">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: "Tax prep reference", href: "/guides/" },
              { label: "Publication corrections" },
            ]}
          />
          <p className="eyebrow">Tax prep reference</p>
          <h1>Publication corrections</h1>
          <p className="lead">
            Check known fixes to IRS volunteer publications before using a page on a return.
          </p>
          <PrepReferenceSubnav active="errata" />
        </div>
      </section>
      <div className="wrap page section-body">
        {verifiedCount === 0 && (
          <CollapsibleNotice
            tone="warn"
            title="No corrections are verified yet"
            summary="Entries remain unpublished until moderator verification"
          >
            <p>
              Listed entries are checked against cited IRS sources. They remain unverified until a
              moderator completes the review.
            </p>
          </CollapsibleNotice>
        )}
        <p>
          <a className="btn btn-outline" href="#report-correction">
            Report a publication issue
          </a>
        </p>
        <div className="tbl-wrap">
          <table className="tbl stack">
            <caption>Published corrections to IRS volunteer publications, with source and review status.</caption>
            <thead>
              <tr>
                {[
                  "Publication and page",
                  "What is wrong",
                  "Do this instead",
                  "Status",
                  "Verified on",
                  "IRS source",
                  "Action",
                ].map((value) => (
                  <th scope="col" key={value}>
                    {value}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {corrections.map((item) => (
                <tr key={item.id}>
                  <td data-label="Publication and page">
                    <span className="mono">{item.publication}</span> {item.page}
                    {item.taxYear ? <span className="small muted"> (TY {item.taxYear})</span> : null}
                  </td>
                  <td data-label="What is wrong">
                    <InlineText text={item.whatIsWrong} />
                  </td>
                  <td data-label="Do this instead">
                    <InlineText text={item.whatToDoInstead} />
                    {item.relatedGuideSlug && (
                      <>
                        {" "}
                        <Link href={`/guides/${item.relatedGuideSlug}/`}>Read the guide</Link>
                      </>
                    )}
                  </td>
                  <td data-label="Status">
                    <Status status={item.status} />
                  </td>
                  <td data-label="Verified on">
                    {item.verifiedOn ? formatDate(item.verifiedOn) : "Not yet verified"}
                  </td>
                  <td data-label="IRS source">
                    <ul className="srcs">
                      {item.primarySources.map((source) => (
                        <li key={source.url}>
                          <External href={source.url}>{source.label}</External>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td data-label="Action">
                    <a
                      className="btn btn-outline btn-sm"
                      href="#report-correction"
                      data-testid={`link-report-${item.id}`}
                      onClick={() => {
                        setPublication(item.publication);
                        setPage(item.page);
                      }}
                    >
                      Flag an update
                    </a>
                  </td>
                </tr>
              ))}
              {corrections.length === 0 && (
                <tr>
                  <td colSpan={7}>No published corrections are listed. You can report an issue for review below.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <section className="formbox" id="report-correction">
          <h2>Report a publication issue</h2>
          <CollapsibleNotice
            tone="info"
            title="Review & privacy details"
            summary="Reviewed before publishing; no taxpayer details"
          >
            <p>
              The publication, page, description, and optional IRS source link are saved for
              moderator review. A report appears publicly only after source verification. Do not
              include taxpayer or client details. Automatic checks flag some name and street-address
              formats, along with common taxpayer-ID, email, and phone patterns, but may miss details.
            </p>
          </CollapsibleNotice>
          {notice && (
            <div
              className={`alert ${notice.kind === "error" ? "alert-warn" : "alert-ok"}`}
              data-testid="status-report-result"
              data-error-code={notice.code}
              role={notice.kind === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              {notice.title && <strong>{notice.title}. </strong>}
              {notice.message}
            </div>
          )}
          <form onSubmit={(e) => void submit(e)}>
            <div className="grid grid-2">
              <div className="field">
                <label className="label" htmlFor="report-publication">
                  Publication
                </label>
                <input
                  data-testid="input-report-publication"
                  className="input"
                  id="report-publication"
                  maxLength={120}
                  required
                  value={publication}
                  onChange={(event) => setPublication(event.target.value)}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="report-page">
                  Page or tab
                </label>
                <input
                  data-testid="input-report-page"
                  className="input"
                  id="report-page"
                  maxLength={40}
                  value={page}
                  onChange={(event) => setPage(event.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="report-what">
                What needs review?
              </label>
              <textarea
                data-testid="input-report-details"
                className="input"
                id="report-what"
                required
                maxLength={1500}
                value={what}
                onChange={(event) => setWhat(event.target.value)}
              />
              <p className="hint">
                Describe the publication error only. Never include taxpayer or client details;
                automatic checks may miss some names, addresses, or other personal details.
              </p>
            </div>
            <div className="field">
              <label className="label" htmlFor="report-source">
                IRS source URL (optional)
              </label>
              <input
                data-testid="input-report-source"
                className="input"
                id="report-source"
                type="url"
                maxLength={500}
                value={sourceUrl}
                onChange={(event) => setSourceUrl(event.target.value)}
              />
            </div>
            <button
              data-testid="button-report-preview"
              className="btn"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Submitting…" : "Submit correction report"}
            </button>
          </form>
        </section>
      </div>
    </SiteShell>
  );
}

export function ErrataPage() {
  return (
    <SiteDataGate section="guides">{(data) => <ErrataPageContent data={data} />}</SiteDataGate>
  );
}
