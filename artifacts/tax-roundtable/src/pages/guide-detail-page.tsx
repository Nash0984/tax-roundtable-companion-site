import { useMemo, useState } from "react";
import { Link, useRoute } from "wouter";
import { AlertTriangle, CalendarDays, Check, GitBranch, Printer, Sparkles } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { RefundableCreditsCheck } from "@/components/refundable-credits-check";
import {
  Breadcrumbs,
  External,
  GuideContent,
  safeHttpsHref,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { useAssistantChat } from "@/lib/assistant-context";
import {
  buildReportCorrectionHref,
  formatApiError,
  formatDate,
  submitGuideHelpful,
  topicNameFromList,
  useGuide,
  useSiteFigures,
  type SiteShellData,
} from "@/lib/site-data";
import { NotFoundPage } from "@/pages/not-found-page";
import {
  buildGuideRevisionHistory,
  matchGuideCorrections,
  matchGuideParameters,
  suggestSimulatorRuleForGuide,
} from "@/tools/living-manual";

function GuideDetailPageContent({
  data,
  guideQuery,
  slug,
}: {
  data: SiteShellData;
  guideQuery: ReturnType<typeof useGuide>;
  slug: string | undefined;
}) {
  const summary = data.guides.find((item) => item.slug === slug);
  const figuresQuery = useSiteFigures(Boolean(summary));
  const { openWithQuestion, setSelectedYear } = useAssistantChat();
  const queryClient = useQueryClient();
  const [feedbackStatus, setFeedbackStatus] = useState<{
    kind: "success" | "error";
    title?: string;
    message: string;
    code?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [counts, setCounts] = useState<{ yes: number; no: number } | null>(null);
  const groupsIoUrl = safeHttpsHref(data.settings.groups_io_url || "");
  const groupsIoLabel = data.settings.groups_io_label || groupsIoUrl;

  const currentGuide = guideQuery.data?.guide;
  const matchedCorrections = useMemo(
    () => (currentGuide ? matchGuideCorrections(currentGuide, data.corrections) : []),
    [currentGuide, data.corrections],
  );
  const matchedParameters = useMemo(
    () =>
      currentGuide
        ? matchGuideParameters(currentGuide, figuresQuery.data?.parameters ?? [])
        : [],
    [currentGuide, figuresQuery.data?.parameters],
  );
  const simulatorRuleId = useMemo(
    () => (currentGuide ? suggestSimulatorRuleForGuide(currentGuide) : null),
    [currentGuide],
  );
  const revisionHistory = useMemo(
    () =>
      currentGuide
        ? buildGuideRevisionHistory(currentGuide, matchedCorrections)
        : [],
    [currentGuide, matchedCorrections],
  );

  if (!summary) return <NotFoundPage />;
  if (!currentGuide) {
    const apiError = guideQuery.error ? formatApiError(guideQuery.error, "general") : null;
    return (
      <SiteShell section="guides">
        <div className="wrap page">
          {apiError ? (
            <>
              <div className="alert alert-warn" role="alert" data-testid="status-guide-error">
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
              <p>Loading guide…</p>
            </div>
          )}
        </div>
      </SiteShell>
    );
  }

  const guide = currentGuide;
  const displayCounts = counts ?? guide.helpful;

  function askAboutGuide(sectionHeading?: string) {
    setSelectedYear(guide.taxYear);
    const prompt = sectionHeading
      ? `For tax year ${guide.taxYear}, summarize the IRS rules and volunteer steps for "${sectionHeading}" from the guide "${guide.title}".`
      : `For tax year ${guide.taxYear}, explain the key eligibility rules, limits, and exceptions for "${guide.title}".`;
    openWithQuestion(prompt, true);
  }

  async function recordHelpful(helpful: boolean) {
    setSubmitting(true);
    setFeedbackStatus(null);
    try {
      const updated = await submitGuideHelpful(guide.slug, helpful);
      setCounts(updated.helpful);
      setFeedbackStatus({
        kind: "success",
        message: "Thank you, your feedback was saved.",
      });
      void queryClient.invalidateQueries({ queryKey: ["site-guide", guide.slug] });
      void queryClient.invalidateQueries({ queryKey: ["site-shell"] });
    } catch (err) {
      const apiError = formatApiError(err, "helpful");
      setFeedbackStatus({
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
      <article className="wrap page article">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "Tax prep guides", href: "/guides/" },
            {
              label: topicNameFromList(data.topics, currentGuide.topicArea),
              href: `/guides/?topic=${currentGuide.topicArea}&year=all`,
            },
            { label: currentGuide.title },
          ]}
        />
        <h1>{currentGuide.title}</h1>
        <ul className="meta">
          <li>
            <CalendarDays size={18} />
            Tax year {currentGuide.taxYear} returns
          </li>
          <li>
            <Check size={18} />
            Last reviewed {formatDate(currentGuide.lastReviewedOn)}
          </li>
          {currentGuide.nextReviewOn && (
            <li>
              Next review:{" "}
              {new Date(`${currentGuide.nextReviewOn}T12:00:00`).toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
              })}
              {currentGuide.reviewTrigger ? `, ${currentGuide.reviewTrigger}` : ""}
            </li>
          )}
        </ul>

        {matchedCorrections.length > 0 && (
          <aside
            className="living-manual-errata"
            role="note"
            aria-label="IRS publication updates affecting sources cited in this guide"
            data-testid="living-manual-errata"
          >
            <div className="living-manual-errata-head">
              <AlertTriangle size={18} aria-hidden="true" />
              <h2>
                {matchedCorrections.length === 1
                  ? "1 publication correction affects sources cited in this guide"
                  : `${matchedCorrections.length} publication corrections affect sources cited in this guide`}
              </h2>
            </div>
            <ul className="living-manual-errata-list">
              {matchedCorrections.slice(0, 3).map((correction) => {
                const srcUrl = safeHttpsHref(correction.primarySources[0]?.url ?? "");
                return (
                  <li key={correction.id}>
                    <p className="living-manual-errata-pub">
                      <strong>{correction.publication}</strong>
                      {correction.page ? ` (p. ${correction.page})` : ""}
                      {" · "}
                      <span>{correction.status}</span>
                    </p>
                    <p className="living-manual-errata-detail">
                      <strong>What changed:</strong> {correction.whatToDoInstead || correction.whatIsWrong}
                    </p>
                    {srcUrl && (
                      <p className="living-manual-errata-src">
                        <External href={srcUrl}>
                          {correction.primarySources[0]?.label || "IRS source"}
                        </External>
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="living-manual-errata-foot">
              <Link href="/errata/">View full publication corrections tracker</Link>
            </p>
          </aside>
        )}

        {matchedParameters.length > 0 && (
          <details className="living-manual-params" data-testid="living-manual-params">
            <summary>
              <span>
                Live {currentGuide.taxYear} rules and tax numbers referenced in this topic ({matchedParameters.length})
              </span>
              <span className="living-manual-params-meta">
                Effective-dated figures · Prior year comparison
              </span>
            </summary>
            <div className="living-manual-params-body">
              <div className="tbl-wrap">
                <table className="tbl numbers-table">
                  <thead>
                    <tr>
                      <th scope="col">Parameter</th>
                      <th scope="col" className="num">TY {currentGuide.taxYear}</th>
                      <th scope="col" className="num">TY {currentGuide.taxYear - 1}</th>
                      <th scope="col" className="num">Change</th>
                      <th scope="col">Authority</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matchedParameters.map((item) => {
                      const authHref = safeHttpsHref(item.current.authorityUrl);
                      return (
                        <tr key={item.key}>
                          <th scope="row">
                            {item.current.label}
                            {item.current.effectiveFrom ? (
                              <span className="credits-note">
                                Effective {item.current.effectiveFrom}
                              </span>
                            ) : null}
                            {item.yearlyHistory.length > 1 && (
                              <span className="living-manual-trajectory">
                                {item.yearlyHistory
                                  .map((h) => `TY${String(h.taxYear).slice(-2)}: ${h.valueText}`)
                                  .join(" -> ")}
                              </span>
                            )}
                          </th>
                          <td className="num numbers-now">{item.current.valueText}</td>
                          <td className="num">{item.prior?.valueText ?? "Not listed"}</td>
                          <td className="num">{item.changeText || "Not listed"}</td>
                          <td>
                            {authHref ? (
                              <External href={authHref}>{item.current.authorityCitation}</External>
                            ) : (
                              item.current.authorityCitation
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {revisionHistory.length > 0 && (
                <div className="living-manual-revisions" data-testid="living-manual-revisions">
                  <h3>Revision &amp; errata diff history</h3>
                  <ul className="living-manual-rev-list">
                    {revisionHistory.map((rev) => {
                      const revHref = safeHttpsHref(rev.sourceUrl ?? "");
                      return (
                        <li key={rev.id} className={`rev-item is-${rev.kind}`}>
                          <div className="rev-head">
                            <strong>{rev.title}</strong>
                            <span className="rev-meta">
                              {rev.date ? `${rev.date} · ` : ""}
                              {rev.status ?? ""}
                            </span>
                          </div>
                          {rev.beforeText && (
                            <p className="rev-diff is-before">
                              <span className="rev-diff-tag">Previously:</span> {rev.beforeText}
                            </p>
                          )}
                          {rev.afterText && (
                            <p className="rev-diff is-after">
                              <span className="rev-diff-tag">
                                {rev.kind === "correction" ? "Current rule:" : "Schedule:"}
                              </span>{" "}
                              {rev.afterText}
                            </p>
                          )}
                          {revHref && (
                            <p className="rev-src">
                              <External href={revHref}>Source</External>
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <p className="living-manual-params-foot no-print">
                <Link href="/figures/">Open complete {currentGuide.taxYear} tax numbers desk sheet</Link>
              </p>
            </div>
          </details>
        )}

        <GuideContent guide={currentGuide} onAskSection={(heading) => askAboutGuide(heading)} />
        {currentGuide.slug === "itin-form-w7-and-prwora-refundable-credit-rules" && (
          <RefundableCreditsCheck embedded />
        )}
        <div className="btn-row actions no-print">
          <button
            type="button"
            className="btn btn-primary"
            data-testid="button-ask-guide"
            onClick={() => askAboutGuide()}
          >
            <Sparkles size={17} aria-hidden="true" /> Ask assistant about this guide
          </button>
          {simulatorRuleId && (
            <Link
              className="btn btn-outline"
              href={`/assistant/?mode=simulator&rule=${simulatorRuleId}`}
              data-testid="link-guide-rule-simulator"
            >
              <GitBranch size={17} aria-hidden="true" /> Test rule &amp; exceptions
            </Link>
          )}
          <Link
            data-testid="link-guide-print"
            className="btn btn-outline"
            href={`/guides/${currentGuide.slug}/print/`}
          >
            <Printer size={18} aria-hidden="true" /> Print or save PDF
          </Link>
        </div>
        <section className="helpful">
          <h2>Was this guide helpful?</h2>
          <div className="btn-row" role="group" aria-label="Was this guide helpful?">
            <button
              data-testid="button-helpful-yes"
              className="btn btn-outline"
              type="button"
              disabled={submitting}
              aria-busy={submitting}
              onClick={() => void recordHelpful(true)}
            >
              {submitting ? "Saving…" : `Yes (${displayCounts.yes})`}
            </button>
            <button
              data-testid="button-helpful-no"
              className="btn btn-outline"
              type="button"
              disabled={submitting}
              aria-busy={submitting}
              onClick={() => void recordHelpful(false)}
            >
              {submitting ? "Saving…" : `No (${displayCounts.no})`}
            </button>
          </div>
          {feedbackStatus?.kind === "error" ? (
            <div
              className="alert alert-warn stack-gap"
              data-testid="status-helpful-response"
              data-error-code={feedbackStatus.code}
              role="alert"
            >
              <strong>{feedbackStatus.title}.</strong> {feedbackStatus.message}
            </div>
          ) : (
            <p
              className="thanks"
              data-testid="status-helpful-response"
              role="status"
              aria-live="polite"
            >
              {feedbackStatus?.message ?? ""}
            </p>
          )}
          <p>
            Found an outdated step or IRS change in this guide?{" "}
            <Link
              href={buildReportCorrectionHref({
                pub: `Guide: ${guide.title}`,
                page: `TY ${guide.taxYear}`,
                note: `Outdated guidance or source change in "${guide.title}": `,
                source: guide.sources[0]?.url,
              })}
              data-testid={`link-report-guide-${guide.slug}`}
            >
              Report a correction
            </Link>
            {groupsIoUrl && (
              <>
                {" "}· Or ask the community on <External href={groupsIoUrl}>{groupsIoLabel}</External>
              </>
            )}
          </p>
        </section>
      </article>
    </SiteShell>
  );
}

export function GuideDetailPage() {
  const [, params] = useRoute("/guides/:slug/");
  const guideQuery = useGuide(params?.slug);
  return (
    <SiteDataGate section="guides">
      {(data) => <GuideDetailPageContent data={data} guideQuery={guideQuery} slug={params?.slug} />}
    </SiteDataGate>
  );
}
