import { useState } from "react";
import { Link, useRoute } from "wouter";
import { CalendarDays, Check, Printer } from "lucide-react";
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
import {
  buildReportCorrectionHref,
  formatApiError,
  formatDate,
  submitGuideHelpful,
  topicNameFromList,
  useGuide,
  type SiteShellData,
} from "@/lib/site-data";
import { NotFoundPage } from "@/pages/not-found-page";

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

  if (!summary) return <NotFoundPage />;
  if (!guideQuery.data) {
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
  const guide = guideQuery.data.guide;
  const currentGuide = guide;

  const displayCounts = counts ?? currentGuide.helpful;

  async function recordHelpful(helpful: boolean) {
    setSubmitting(true);
    setFeedbackStatus(null);
    try {
      const updated = await submitGuideHelpful(currentGuide.slug, helpful);
      setCounts(updated.helpful);
      setFeedbackStatus({
        kind: "success",
        message: "Thank you — your feedback was saved.",
      });
      void queryClient.invalidateQueries({ queryKey: ["site-guide", currentGuide.slug] });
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
        <GuideContent guide={currentGuide} />
        {currentGuide.slug === "itin-form-w7-and-prwora-refundable-credit-rules" && (
          <RefundableCreditsCheck embedded />
        )}
        <div className="btn-row actions">
          <Link
            data-testid="link-guide-print"
            className="btn btn-outline"
            href={`/guides/${currentGuide.slug}/print/`}
          >
            <Printer size={18} /> Print or save PDF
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
