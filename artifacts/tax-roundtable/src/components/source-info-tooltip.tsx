import { Info } from "lucide-react";
import { formatDate, useSiteData } from "@/lib/site-data";
import { PERSONAL_DETAILS_GUIDANCE } from "@/privacy/find-taxpayer-id-numbers";

export function SourceInfoTooltip({
  variant = "compact",
}: {
  variant?: "compact" | "privacy";
}) {
  const { data } = useSiteData();
  const contentAsOf = data?.contentAsOf ? formatDate(data.contentAsOf) : "";
  const disclaimer =
    data?.settings.footer_disclaimer ||
    "Independent reference for free tax preparation volunteers. Not an official IRS website.";

  const summaryText =
    variant === "privacy"
      ? "Privacy & source checks"
      : contentAsOf
        ? `Verified ${contentAsOf}`
        : "Source & verification info";

  return (
    <details className={`source-info-tip source-info-tip-${variant}`}>
      <summary>
        <Info size={14} aria-hidden="true" />
        <span>{summaryText}</span>
      </summary>
      <div className="source-info-popover" role="note">
        <p>{disclaimer}</p>
        {contentAsOf && (
          <p>
            <strong>Latest source check:</strong> {contentAsOf}. All guides, tax-year figures, and
            publication corrections link to primary IRS documents.
          </p>
        )}
        {variant === "privacy" && (
          <p>
            <strong>Privacy:</strong> Questions are not saved here. To look up IRS passages and
            stream a cited answer, your question is sent to our AI research service. Never enter
            {PERSONAL_DETAILS_GUIDANCE}
          </p>
        )}
      </div>
    </details>
  );
}
