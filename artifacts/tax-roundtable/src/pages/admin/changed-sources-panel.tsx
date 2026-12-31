import { useState } from "react";
import { Badge } from "@/components/content-ui";
import {
  checkOffSource,
  formatApiError,
  formatDate,
  queryClient,
  type SourceChecksRecord,
} from "@/lib/site-data";
import { runWarning } from "./changed-sources";

const STATUS_LABEL = { changed: "Changed", unreachable: "Cannot be downloaded", too_large: "Too large to check" };

export function ChangedSourcesPanel({
  sourceChecks,
  canModerate,
}: {
  sourceChecks: SourceChecksRecord;
  canModerate: boolean;
}) {
  const [saving, setSaving] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const warning = runWarning(sourceChecks.lastRunAt, new Date());

  async function checkOff(url: string, changedAt: string) {
    setSaving(url);
    setErrorMessage("");
    try {
      await checkOffSource(url, changedAt);
      await queryClient.invalidateQueries({ queryKey: ["site-moderator"] });
    } catch (err) {
      setErrorMessage(formatApiError(err, "moderator").message);
    } finally {
      setSaving("");
    }
  }

  return (
    <section className="card panel stack-gap" id="desk-changed-sources">
      <h2>Changed sources</h2>
      {warning && (
        <div className="alert alert-warn" role="status">
          {warning}
        </div>
      )}
      {errorMessage && (
        <div className="alert alert-warn" role="alert">
          {errorMessage}
        </div>
      )}
      {sourceChecks.items.length ? (
        <ul className="alist" data-testid="list-admin-changed-sources">
          {sourceChecks.items.map((item) => (
            <li key={item.url}>
              <p style={{ overflowWrap: "anywhere" }}>
                <a href={item.url} target="_blank" rel="noreferrer">
                  {item.url}
                </a>
              </p>
              <p>
                <Badge tone={item.status === "changed" ? "b-amber" : "b-gray"}>
                  {STATUS_LABEL[item.status]}
                </Badge>
                {item.changedAt ? ` on ${formatDate(item.changedAt.slice(0, 10))}` : ""}
              </p>
              {item.missingNumbers.length > 0 && (
                <p>
                  <strong>No longer in the source:</strong> {item.missingNumbers.join("; ")}
                </p>
              )}
              {(
                [
                  ["Tax numbers", item.figures],
                  ["Guides", item.guides],
                  ["Corrections", item.corrections],
                ] as const
              ).map(([label, names]) =>
                names.length ? (
                  <p key={label} className="small muted">
                    {label}: {names.join("; ")}
                  </p>
                ) : null,
              )}
              {canModerate && item.changedAt && (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={saving !== ""}
                  onClick={() => void checkOff(item.url, item.changedAt!)}
                >
                  {saving === item.url ? "Saving…" : "Mark checked"}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No sources have changed since they were last checked.</p>
      )}
    </section>
  );
}
