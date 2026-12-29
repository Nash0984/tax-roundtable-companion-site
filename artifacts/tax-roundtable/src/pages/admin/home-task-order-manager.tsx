import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Badge, Status } from "@/components/content-ui";
import {
  formatApiError,
  queryClient,
  updateHomeTaskOrder,
  type HomeTaskPromptRecord,
} from "@/lib/site-data";

export const PRIMARY_HOME_TASK_SLOTS = 4;

function moveItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function HomeTaskOrderManager({
  savedTasks,
  canModerate,
  accessLoading,
  accessMessage,
}: {
  savedTasks: HomeTaskPromptRecord[];
  canModerate: boolean;
  accessLoading: boolean;
  accessMessage: string;
}) {
  const [draftTasks, setDraftTasks] = useState<HomeTaskPromptRecord[]>(savedTasks);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const savedSignature = savedTasks.map((task) => task.id).join("|");
  const draftSignature = draftTasks.map((task) => task.id).join("|");
  const hasChanges = savedSignature !== draftSignature;

  useEffect(() => {
    setDraftTasks(savedTasks);
  }, [savedSignature, savedTasks]);

  async function saveOrder() {
    if (!canModerate || !hasChanges || saving) return;
    setSaving(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const result = await updateHomeTaskOrder(draftTasks.map((task) => task.id));
      setDraftTasks(result.homeTasks);
      setStatusMessage("Homepage task order saved. The homepage now reflects this order.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["site-shell"] }),
        queryClient.invalidateQueries({ queryKey: ["site-bootstrap"] }),
        queryClient.invalidateQueries({ queryKey: ["site-moderator"] }),
      ]);
    } catch (err) {
      setErrorMessage(formatApiError(err, "moderator").message);
    } finally {
      setSaving(false);
    }
  }

  function resetOrder() {
    setDraftTasks(savedTasks);
    setErrorMessage("");
    setStatusMessage("");
  }

  return (
    <section className="card panel stack-gap" id="desk-home-tasks">
      <div className="head-row">
        <h2>Homepage task order</h2>
        <Link href="/">View live homepage</Link>
      </div>
      <p className="muted">
        Positions 1–{PRIMARY_HOME_TASK_SLOTS} appear in the homepage primary action panel (“Start
        with a task”). Remaining tasks appear below under “More volunteer tasks.” Adjust this order
        when volunteer walkthrough feedback or filing-season needs change.
      </p>
      {!accessLoading && !canModerate && (
        <div className="alert alert-info">
          {accessMessage || "Sign in with a verified moderator account to reorder homepage tasks."}{" "}
          <Link href="/sign-in">Sign in</Link>
        </div>
      )}
      {statusMessage && (
        <div className="alert alert-info" role="status" aria-live="polite" data-testid="status-home-task-order">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="alert alert-warn" role="alert" data-testid="error-home-task-order">
          {errorMessage}
        </div>
      )}
      {draftTasks.length > 0 ? (
        <>
          <ol className="home-task-order-list" data-testid="list-admin-home-tasks">
            {draftTasks.map((task, index) => {
              const isPrimary = index < PRIMARY_HOME_TASK_SLOTS;
              return (
                <li
                  key={task.id}
                  className={`home-task-order-row${isPrimary ? " is-primary" : ""}`}
                  data-testid={`row-home-task-${task.id}`}
                >
                  <span className="home-task-order-pos" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="home-task-order-meta">
                    <div className="home-task-order-title-row">
                      <strong>{task.label}</strong>
                      <Badge tone={isPrimary ? "b-blue" : "b-gray"}>
                        {isPrimary ? "Top 4 · Primary panel" : "Below · More tasks"}
                      </Badge>
                    </div>
                    <p className="small muted mono">{task.href || "/guides/"}</p>
                  </div>
                  {canModerate && (
                    <div className="home-task-order-controls">
                      <button
                        type="button"
                        className="btn btn-outline btn-icon"
                        disabled={saving || index === 0}
                        aria-label={`Move "${task.label}" up`}
                        data-testid={`button-move-up-${task.id}`}
                        onClick={() => {
                          setStatusMessage("");
                          setErrorMessage("");
                          setDraftTasks((prev) => moveItem(prev, index, index - 1));
                        }}
                      >
                        <ArrowUp size={16} aria-hidden="true" />
                        <span>Up</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-icon"
                        disabled={saving || index === draftTasks.length - 1}
                        aria-label={`Move "${task.label}" down`}
                        data-testid={`button-move-down-${task.id}`}
                        onClick={() => {
                          setStatusMessage("");
                          setErrorMessage("");
                          setDraftTasks((prev) => moveItem(prev, index, index + 1));
                        }}
                      >
                        <ArrowDown size={16} aria-hidden="true" />
                        <span>Down</span>
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {canModerate && (
            <div className="home-task-order-actions">
              <button
                type="button"
                className="btn"
                disabled={!hasChanges || saving}
                data-testid="button-save-home-task-order"
                onClick={() => void saveOrder()}
              >
                {saving ? "Saving…" : "Save task order"}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={!hasChanges || saving}
                data-testid="button-reset-home-task-order"
                onClick={resetOrder}
              >
                Reset
              </button>
              {hasChanges && (
                <span className="small muted" role="status" aria-live="polite">
                  Unsaved order changes
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <p className="muted">No active homepage tasks are currently configured.</p>
      )}
    </section>
  );
}
