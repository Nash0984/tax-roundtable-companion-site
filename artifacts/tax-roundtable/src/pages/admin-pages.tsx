import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Badge, Breadcrumbs, SiteShell, Status } from "@/components/content-ui";
import {
  formatApiError,
  formatDate,
  plain,
  queryClient,
  updateHomeTaskOrder,
  useModeratorData,
  usePartnerAccess,
  type HomeTaskPromptRecord,
  createIrsCalendarMilestone,
  deactivateIrsCalendarMilestone,
  updateIrsCalendarMilestone,
  useAdminIrsCalendarMilestones,
  type AdminIrsCalendarMilestone,
  type IrsCalendarMilestoneInput,
  createAdminRejectCode,
  deactivateAdminRejectCode,
  updateAdminRejectCode,
  useAdminRejectCodes,
  type AdminRejectCodeRecord,
  type RejectCodeInput,
  type SiteShellData,
} from "@/lib/site-data";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  getGetSiteSettingsQueryKey,
  useGetSiteSettings,
  useUpdateSiteSettings,
  type SiteSettings,
} from "@workspace/api-client-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
const PRIMARY_HOME_TASK_SLOTS = 4;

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

function HomeTaskOrderManager({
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

const milestoneCategories = [
  ["filing_window", "Filing window"],
  ["information_returns", "Information returns"],
  ["refund_rule", "Refund rule"],
  ["deadline", "Deadline"],
  ["support", "Support"],
  ["review", "Review"],
] as const;

function isCalendarDate(value: string) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isOfficialIrsUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "irs.gov" || url.hostname.endsWith(".irs.gov")) &&
      !url.username &&
      !url.password &&
      !url.port
    );
  } catch {
    return false;
  }
}

const milestoneFormSchema = z.object({
  taxYear: z.number().int().min(1900).max(2200),
  title: z.string().trim().min(1, "Enter a milestone title.").max(200),
  milestoneDate: z.string().refine(isCalendarDate, "Enter a valid calendar date."),
  dateDisplay: z.string().max(120),
  category: z.enum([
    "filing_window",
    "information_returns",
    "refund_rule",
    "deadline",
    "support",
    "review",
  ]),
  description: z.string().max(2000),
  sourceLabel: z.string().trim().min(1, "Enter an IRS source label.").max(160),
  sourceUrl: z
    .string()
    .trim()
    .max(1000)
    .refine(isOfficialIrsUrl, "Use an HTTPS link on irs.gov or one of its subdomains."),
  verifiedOn: z.string().refine(
    (value) => Boolean(value) && isCalendarDate(value),
    "Enter a valid verification date.",
  ),
  sortOrder: z.number().int().min(0).max(10000),
  isActive: z.boolean(),
});

type MilestoneFormValues = z.infer<typeof milestoneFormSchema>;

function newMilestoneValues(taxYear: number): MilestoneFormValues {
  return {
    taxYear,
    title: "",
    milestoneDate: "",
    dateDisplay: "",
    category: "deadline",
    description: "",
    sourceLabel: "",
    sourceUrl: "",
    verifiedOn: new Date().toISOString().slice(0, 10),
    sortOrder: 100,
    isActive: true,
  };
}

function milestoneFormValues(milestone: AdminIrsCalendarMilestone): MilestoneFormValues {
  return {
    taxYear: milestone.taxYear,
    title: milestone.title,
    milestoneDate: milestone.milestoneDate,
    dateDisplay: milestone.dateDisplay,
    category: milestone.category as MilestoneFormValues["category"],
    description: milestone.description,
    sourceLabel: milestone.sourceLabel,
    sourceUrl: milestone.sourceUrl,
    verifiedOn: milestone.verifiedOn,
    sortOrder: milestone.sortOrder,
    isActive: milestone.isActive,
  };
}

function IrsCalendarMilestoneManager() {
  const access = usePartnerAccess();
  const canManage = Boolean(
    access.data?.verifiedMember &&
      (access.data.role === "moderator" || access.data.role === "admin"),
  );
  const milestoneQuery = useAdminIrsCalendarMilestones(canManage);
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const form = useForm<MilestoneFormValues>({
    resolver: zodResolver(milestoneFormSchema),
    defaultValues: newMilestoneValues(0),
  });
  const years = milestoneQuery.data?.taxYears ?? [];

  useEffect(() => {
    if (!editingId && years.length > 0 && form.getValues("taxYear") === 0) {
      form.setValue("taxYear", years[0], { shouldValidate: true });
    }
  }, [editingId, form, years]);

  const saveMutation = useMutation({
    mutationFn: async (values: MilestoneFormValues) => {
      const payload: IrsCalendarMilestoneInput = {
        ...values,
        milestoneDate: values.milestoneDate || null,
      };
      return editingId
        ? updateIrsCalendarMilestone(editingId, payload)
        : createIrsCalendarMilestone(payload);
    },
    onSuccess: async (saved) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-irs-calendar-milestones"] }),
        queryClient.invalidateQueries({ queryKey: ["site-calendar"] }),
      ]);
      setNotice(`“${saved.title}” was saved. The public calendar has been refreshed.`);
      setEditingId(null);
      form.reset(newMilestoneValues(years[0] ?? 0));
    },
    onError: (error) => setNotice(formatApiError(error, "moderator").message),
  });

  const deactivateMutation = useMutation({
    mutationFn: deactivateIrsCalendarMilestone,
    onSuccess: async (saved) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-irs-calendar-milestones"] }),
        queryClient.invalidateQueries({ queryKey: ["site-calendar"] }),
      ]);
      setNotice(`“${saved.title}” was removed from the public calendar.`);
      if (editingId === saved.id) {
        setEditingId(null);
        form.reset(newMilestoneValues(years[0] ?? 0));
      }
    },
    onError: (error) => setNotice(formatApiError(error, "moderator").message),
  });

  function startEditing(milestone: AdminIrsCalendarMilestone) {
    setNotice("");
    setEditingId(milestone.id);
    saveMutation.reset();
    deactivateMutation.reset();
    form.reset(milestoneFormValues(milestone));
  }

  function startCreating() {
    setNotice("");
    setEditingId(null);
    saveMutation.reset();
    deactivateMutation.reset();
    form.reset(newMilestoneValues(years[0] ?? 0));
  }

  const submitMilestone = form.handleSubmit((values) => saveMutation.mutate(values));
  const busy = saveMutation.isPending || deactivateMutation.isPending;

  return (
    <section className="card panel stack-gap" id="desk-irs-calendar-milestones">
      <h2>IRS calendar milestones</h2>
      <p className="muted">
        Add or update dates using an official IRS source. Only active milestones appear on the public
        calendar.
      </p>
      {access.isLoading ? (
        <p role="status" data-testid="status-irs-milestone-access">Checking moderator access…</p>
      ) : access.error ? (
        <div className="alert alert-warn" role="alert" data-testid="status-irs-milestone-access-error">
          <strong>Moderator access could not be checked.</strong>{" "}
          <button type="button" className="linkbtn" onClick={() => void access.refetch()}>
            Retry
          </button>
        </div>
      ) : !canManage ? (
        <div className="access-panel unauthorized-panel" data-testid="status-irs-milestone-restricted">
          <div>
            <p className="eyebrow">Restricted calendar editor</p>
            <p>
              {access.data?.message ||
                "Sign in with a verified moderator account to manage IRS dates."}
            </p>
            <Link className="btn" href="/sign-in">Sign in as a moderator</Link>
          </div>
        </div>
      ) : milestoneQuery.isLoading ? (
        <p role="status" data-testid="status-irs-milestones-loading">Loading IRS milestones…</p>
      ) : milestoneQuery.error ? (
        <div className="alert alert-warn" role="alert" data-testid="status-irs-milestones-error">
          <strong>{formatApiError(milestoneQuery.error, "moderator").message}</strong>{" "}
          <button type="button" className="linkbtn" onClick={() => void milestoneQuery.refetch()}>
            Retry
          </button>
        </div>
      ) : (
        <>
          {notice && <div className="alert alert-info" role="status" aria-live="polite" data-testid="status-irs-milestone-save">{notice}</div>}
          <div className="desk-actions">
            <button
              type="button"
              className="btn btn-outline"
              data-testid="button-new-irs-milestone"
              disabled={busy || years.length === 0}
              onClick={startCreating}
            >
              Add a milestone
            </button>
            {years.length === 0 && <span className="hint">Add a tax season before creating a milestone.</span>}
          </div>
          <Form {...form}>
            <form className="milestone-editor" onSubmit={(event) => void submitMilestone(event)}>
              <h3>{editingId ? "Edit IRS milestone" : "Add an IRS milestone"}</h3>
              <div className="grid grid-2">
                <FormField
                  control={form.control}
                  name="taxYear"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Tax year</FormLabel>
                      <FormControl>
                        <select
                          className="input"
                          data-testid="select-irs-milestone-tax-year"
                          value={field.value}
                          onChange={(event) => field.onChange(Number(event.target.value))}
                          disabled={busy || years.length === 0}
                        >
                          {years.map((year) => <option key={year} value={year}>{year}</option>)}
                        </select>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Milestone title</FormLabel>
                      <FormControl>
                        <input className="input" data-testid="input-irs-milestone-title" maxLength={200} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="milestoneDate"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Date, if exact</FormLabel>
                      <FormControl>
                        <input className="input" type="date" data-testid="input-irs-milestone-date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="dateDisplay"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Public date text</FormLabel>
                      <FormControl>
                        <input className="input" data-testid="input-irs-milestone-date-display" maxLength={120} placeholder="For date ranges or wording such as “After February 15”" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Category</FormLabel>
                      <FormControl>
                        <select className="input" data-testid="select-irs-milestone-category" {...field}>
                          {milestoneCategories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sortOrder"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Display order</FormLabel>
                      <FormControl>
                        <input className="input" type="number" min={0} max={10000} data-testid="input-irs-milestone-sort-order" {...field} onChange={(event) => field.onChange(event.target.value === "" ? Number.NaN : Number(event.target.value))} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem className="field field-wide">
                      <FormLabel className="label">Description</FormLabel>
                      <FormControl>
                        <textarea className="input" rows={3} maxLength={2000} data-testid="input-irs-milestone-description" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sourceLabel"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">IRS source label</FormLabel>
                      <FormControl>
                        <input className="input" maxLength={160} data-testid="input-irs-milestone-source-label" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sourceUrl"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">IRS source URL</FormLabel>
                      <FormControl>
                        <input className="input" type="url" inputMode="url" placeholder="https://www.irs.gov/…" maxLength={1000} data-testid="input-irs-milestone-source-url" {...field} />
                      </FormControl>
                      <p className="hint">Must use HTTPS and an official irs.gov domain.</p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="verifiedOn"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Source checked on</FormLabel>
                      <FormControl>
                        <input className="input" type="date" data-testid="input-irs-milestone-verified-on" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormControl>
                        <label className="milestone-active-control">
                          <input
                            type="checkbox"
                            checked={field.value}
                            onChange={field.onChange}
                            data-testid="input-irs-milestone-active"
                          />
                          Show on the public calendar
                        </label>
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
              {saveMutation.error && (
                <p className="hint" role="alert" data-testid="status-irs-milestone-form-error">
                  {formatApiError(saveMutation.error, "moderator").message}
                </p>
              )}
              <div className="btn-row">
                <button className="btn" type="submit" data-testid="button-save-irs-milestone" disabled={busy || years.length === 0}>
                  {saveMutation.isPending ? "Saving…" : editingId ? "Save changes" : "Create milestone"}
                </button>
                {editingId && (
                  <button
                    className="btn btn-outline"
                    type="button"
                    data-testid="button-cancel-irs-milestone-edit"
                    disabled={busy}
                    onClick={startCreating}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </form>
          </Form>
          <div className="milestone-admin-list" data-testid="list-irs-milestones">
            {milestoneQuery.data?.milestones.map((milestone) => (
              <article className="milestone-admin-card" key={milestone.id} data-testid={`card-irs-milestone-${milestone.id}`}>
                <div className="milestone-admin-heading">
                  <h3>{milestone.title}</h3>
                  <span className={`submission-status ${milestone.isActive ? "status-approved" : "status-inactive"}`}>
                    {milestone.isActive ? "Public" : "Inactive"}
                  </span>
                </div>
                <p className="small muted">
                  Tax year {milestone.taxYear} · {milestone.dateDisplay || formatDate(milestone.milestoneDate) || "Date unavailable"} · {milestone.category.replaceAll("_", " ")}
                </p>
                <p className="small">
                  <a href={milestone.sourceUrl} target="_blank" rel="noopener noreferrer" data-testid={`link-irs-milestone-source-${milestone.id}`}>
                    {milestone.sourceLabel} <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </p>
                <div className="btn-row">
                  <button className="btn btn-outline" type="button" data-testid={`button-edit-irs-milestone-${milestone.id}`} disabled={busy} onClick={() => startEditing(milestone)}>
                    {milestone.isActive ? "Edit" : "Edit or reactivate"}
                  </button>
                  {milestone.isActive && (
                    <button
                      className="btn btn-danger-outline"
                      type="button"
                      data-testid={`button-deactivate-irs-milestone-${milestone.id}`}
                      disabled={busy}
                      onClick={() => {
                        setNotice("");
                        deactivateMutation.mutate(milestone.id);
                      }}
                    >
                      Deactivate
                    </button>
                  )}
                </div>
              </article>
            ))}
            {milestoneQuery.data?.milestones.length === 0 && (
              <p className="muted" data-testid="empty-irs-milestones">No IRS milestones have been added yet.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

const rejectCodeFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Enter a reject code (for example IND-031-04).")
    .max(40)
    .refine(
      (v) => /^[A-Za-z0-9][A-Za-z0-9-]{1,39}$/.test(v),
      "Use letters, numbers, and hyphens only.",
    ),
  title: z.string().trim().min(3, "Enter a title.").max(200),
  category: z.string().trim().min(2, "Enter a category.").max(80),
  severity: z.enum(["very-common", "common", "situational"]),
  summary: z.string().trim().min(5, "Enter a summary.").max(1200),
  fixStepsText: z
    .string()
    .trim()
    .refine(
      (v) =>
        v
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean).length > 0,
      "Enter at least one fix step (one per line).",
    ),
  taxslayerPath: z.string().max(300),
  authorityCitation: z.string().trim().min(2, "Enter an IRS source citation.").max(200),
  authorityUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((value) => {
      if (!value) return true;
      try {
        const url = new URL(value);
        return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
      } catch {
        return false;
      }
    }, "Authority URL must start with https://."),
  relatedFormsText: z.string().max(300),
  taxYear: z.number().int().min(2000).max(2100),
  verifiedOn: z.string().refine(
    (value) => Boolean(value) && isCalendarDate(value),
    "Enter a valid verification date.",
  ),
  isActive: z.boolean(),
});

type RejectCodeFormValues = z.infer<typeof rejectCodeFormSchema>;

function newRejectCodeValues(taxYear: number): RejectCodeFormValues {
  return {
    code: "",
    title: "",
    category: "Identity & IP PIN",
    severity: "common",
    summary: "",
    fixStepsText: "",
    taxslayerPath: "",
    authorityCitation: "",
    authorityUrl: "",
    relatedFormsText: "",
    taxYear: taxYear || new Date().getFullYear(),
    verifiedOn: new Date().toISOString().slice(0, 10),
    isActive: true,
  };
}

function rejectCodeFormValues(item: AdminRejectCodeRecord): RejectCodeFormValues {
  return {
    code: item.code,
    title: item.title,
    category: item.category,
    severity: (item.severity === "very-common" || item.severity === "situational"
      ? item.severity
      : "common") as RejectCodeFormValues["severity"],
    summary: item.summary,
    fixStepsText: item.fixSteps.join("\n"),
    taxslayerPath: item.taxslayerPath,
    authorityCitation: item.authorityCitation,
    authorityUrl: item.authorityUrl,
    relatedFormsText: item.relatedForms.join(", "),
    taxYear: item.taxYear,
    verifiedOn: item.verifiedOn || new Date().toISOString().slice(0, 10),
    isActive: item.isActive,
  };
}

function RejectCodeManager() {
  const access = usePartnerAccess();
  const canManage = Boolean(
    access.data?.verifiedMember &&
      (access.data.role === "moderator" || access.data.role === "admin"),
  );
  const rejectQuery = useAdminRejectCodes(canManage);
  const qc = useQueryClient();
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("");

  const years = rejectQuery.data?.taxYears ?? [];
  const defaultYear = years[0] ?? new Date().getFullYear();

  const form = useForm<RejectCodeFormValues>({
    resolver: zodResolver(rejectCodeFormSchema),
    defaultValues: newRejectCodeValues(defaultYear),
  });

  useEffect(() => {
    if (!editingCode && years.length > 0 && form.getValues("taxYear") === 0) {
      form.setValue("taxYear", years[0], { shouldValidate: true });
    }
  }, [editingCode, form, years]);

  const saveMutation = useMutation({
    mutationFn: async (values: RejectCodeFormValues) => {
      const payload: RejectCodeInput = {
        code: values.code.trim().toUpperCase(),
        title: values.title.trim(),
        category: values.category.trim(),
        severity: values.severity,
        summary: values.summary.trim(),
        fixSteps: values.fixStepsText
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
        taxslayerPath: values.taxslayerPath.trim(),
        authorityCitation: values.authorityCitation.trim(),
        authorityUrl: values.authorityUrl.trim(),
        relatedForms: values.relatedFormsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        taxYear: values.taxYear,
        verifiedOn: values.verifiedOn,
        isActive: values.isActive,
      };
      return editingCode
        ? updateAdminRejectCode(editingCode, payload)
        : createAdminRejectCode(payload);
    },
    onSuccess: async (saved) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin-reject-codes"] }),
        qc.invalidateQueries({ queryKey: ["site-letters-and-rejects"] }),
        qc.invalidateQueries({ queryKey: ["site-bootstrap"] }),
      ]);
      setNotice(`Reject code ${saved.code} was saved and is live on both web and mobile.`);
      setEditingCode(null);
      form.reset(newRejectCodeValues(defaultYear));
    },
    onError: (error) => setNotice(formatApiError(error, "moderator").message),
  });

  const deactivateMutation = useMutation({
    mutationFn: deactivateAdminRejectCode,
    onSuccess: async (saved) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin-reject-codes"] }),
        qc.invalidateQueries({ queryKey: ["site-letters-and-rejects"] }),
        qc.invalidateQueries({ queryKey: ["site-bootstrap"] }),
      ]);
      setNotice(`Reject code ${saved.code} was hidden from the public lookup.`);
      if (editingCode === saved.code) {
        setEditingCode(null);
        form.reset(newRejectCodeValues(defaultYear));
      }
    },
    onError: (error) => setNotice(formatApiError(error, "moderator").message),
  });

  function startEditing(item: AdminRejectCodeRecord) {
    setNotice("");
    setEditingCode(item.code);
    saveMutation.reset();
    deactivateMutation.reset();
    form.reset(rejectCodeFormValues(item));
  }

  function startCreating() {
    setNotice("");
    setEditingCode(null);
    saveMutation.reset();
    deactivateMutation.reset();
    form.reset(newRejectCodeValues(defaultYear));
  }

  const submitRejectCode = form.handleSubmit((values) => saveMutation.mutate(values));
  const busy = saveMutation.isPending || deactivateMutation.isPending;

  const allCodes = rejectQuery.data?.rejectCodes ?? [];
  const filteredCodes = filter.trim()
    ? allCodes.filter((item) => {
        const q = filter.trim().toLowerCase();
        return (
          item.code.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.taxslayerPath.toLowerCase().includes(q)
        );
      })
    : allCodes;

  return (
    <section className="card panel stack-gap" id="desk-reject-codes">
      <div className="head-row">
        <h2>E-file reject codes</h2>
        <Link href="/letters-and-rejects/">View public lookup</Link>
      </div>
      <p className="muted">
        Add new IRS MeF reject codes or update TaxSlayer navigation paths and fix checklists mid-season.
        Active entries publish immediately to the web lookup and Tax Roundtable Mobile.
      </p>
      {!canManage ? (
        <div className="alert alert-info">
          Sign in with a verified moderator account to manage e-file reject codes.
        </div>
      ) : rejectQuery.isLoading ? (
        <p role="status" data-testid="status-admin-reject-codes-loading">Loading e-file reject codes…</p>
      ) : rejectQuery.error ? (
        <div className="alert alert-warn" role="alert">
          <strong>{formatApiError(rejectQuery.error, "moderator").message}</strong>{" "}
          <button type="button" className="linkbtn" onClick={() => void rejectQuery.refetch()}>
            Retry
          </button>
        </div>
      ) : (
        <>
          {notice && (
            <div className="alert alert-info" role="status" aria-live="polite" data-testid="status-reject-code-save">
              {notice}
            </div>
          )}
          <div className="desk-actions">
            <button
              type="button"
              className="btn btn-outline"
              data-testid="button-new-reject-code"
              disabled={busy}
              onClick={startCreating}
            >
              Add a reject code
            </button>
          </div>
          <Form {...form}>
            <form className="milestone-editor" onSubmit={(event) => void submitRejectCode(event)}>
              <h3>{editingCode ? `Edit reject code ${editingCode}` : "Add an e-file reject code"}</h3>
              <div className="grid grid-2">
                <FormField
                  control={form.control}
                  name="code"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Reject code</FormLabel>
                      <FormControl>
                        <input
                          className="input mono"
                          data-testid="input-reject-code"
                          placeholder="IND-031-04"
                          maxLength={40}
                          disabled={busy || Boolean(editingCode)}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Short title</FormLabel>
                      <FormControl>
                        <input className="input" data-testid="input-reject-title" maxLength={200} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Category</FormLabel>
                      <FormControl>
                        <input
                          className="input"
                          data-testid="input-reject-category"
                          placeholder="Prior-Year AGI, Identity & IP PIN, ACA / 1095-A…"
                          maxLength={80}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="severity"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Frequency</FormLabel>
                      <FormControl>
                        <select className="input" data-testid="select-reject-severity" {...field}>
                          <option value="very-common">Very common</option>
                          <option value="common">Common</option>
                          <option value="situational">Situational</option>
                        </select>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="taxslayerPath"
                  render={({ field }) => (
                    <FormItem className="field field-wide">
                      <FormLabel className="label">TaxSlayer navigation path</FormLabel>
                      <FormControl>
                        <input
                          className="input"
                          data-testid="input-reject-taxslayer-path"
                          placeholder="e.g. E-File → Prior Year AGI → Enter 0 if non-filer"
                          maxLength={300}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="summary"
                  render={({ field }) => (
                    <FormItem className="field field-wide">
                      <FormLabel className="label">Why this reject happens</FormLabel>
                      <FormControl>
                        <textarea className="input" rows={2} maxLength={1200} data-testid="input-reject-summary" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="fixStepsText"
                  render={({ field }) => (
                    <FormItem className="field field-wide">
                      <FormLabel className="label">Fix checklist (one step per line)</FormLabel>
                      <FormControl>
                        <textarea
                          className="input"
                          rows={4}
                          data-testid="input-reject-fix-steps"
                          placeholder={"Confirm the taxpayer's prior-year Form 1040 Line 11.\nIf they did not file or filed late, enter $0."}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="authorityCitation"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">IRS source citation</FormLabel>
                      <FormControl>
                        <input
                          className="input"
                          data-testid="input-reject-authority-citation"
                          placeholder="IRS Publication 4012, Tab K"
                          maxLength={200}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="authorityUrl"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">IRS source URL (optional HTTPS)</FormLabel>
                      <FormControl>
                        <input
                          className="input"
                          type="url"
                          placeholder="https://www.irs.gov/…"
                          maxLength={1000}
                          data-testid="input-reject-authority-url"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="relatedFormsText"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Related forms (comma-separated)</FormLabel>
                      <FormControl>
                        <input
                          className="input"
                          placeholder="Form 1040, Form 8962, Form 1095-A"
                          maxLength={300}
                          data-testid="input-reject-related-forms"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="taxYear"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Tax year</FormLabel>
                      <FormControl>
                        <input
                          className="input"
                          type="number"
                          min={2000}
                          max={2100}
                          data-testid="input-reject-tax-year"
                          {...field}
                          onChange={(e) => field.onChange(Number(e.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="verifiedOn"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormLabel className="label">Verified on</FormLabel>
                      <FormControl>
                        <input className="input" type="date" data-testid="input-reject-verified-on" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="field">
                      <FormControl>
                        <label className="milestone-active-control">
                          <input
                            type="checkbox"
                            checked={field.value}
                            onChange={field.onChange}
                            data-testid="input-reject-active"
                          />
                          Show in public reject lookup
                        </label>
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
              <div className="btn-row">
                <button className="btn" type="submit" data-testid="button-save-reject-code" disabled={busy}>
                  {saveMutation.isPending
                    ? "Saving…"
                    : editingCode
                      ? "Save reject code"
                      : "Create reject code"}
                </button>
                {editingCode && (
                  <button
                    className="btn btn-outline"
                    type="button"
                    data-testid="button-cancel-reject-code-edit"
                    disabled={busy}
                    onClick={startCreating}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </form>
          </Form>
          <div className="field">
            <label className="label" htmlFor="admin-reject-filter">Filter stored reject codes</label>
            <input
              id="admin-reject-filter"
              type="search"
              className="input"
              placeholder="Filter by code, category, or TaxSlayer path…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          <div className="milestone-admin-list" data-testid="list-admin-reject-codes">
            {filteredCodes.map((item) => (
              <article className="milestone-admin-card" key={item.code} data-testid={`card-admin-reject-${item.code}`}>
                <div className="milestone-admin-heading">
                  <h3>
                    <span className="mono">{item.code}</span> — {item.title}
                  </h3>
                  <span className={`submission-status ${item.isActive ? "status-approved" : "status-inactive"}`}>
                    {item.isActive ? "Public" : "Hidden"}
                  </span>
                </div>
                <p className="small muted">
                  {item.category} · TY {item.taxYear} · {item.fixSteps.length} fix{" "}
                  {item.fixSteps.length === 1 ? "step" : "steps"}
                  {item.verifiedOn ? ` · Verified ${formatDate(item.verifiedOn)}` : ""}
                </p>
                {item.taxslayerPath && (
                  <p className="small">
                    <strong>TaxSlayer:</strong> {item.taxslayerPath}
                  </p>
                )}
                <div className="btn-row">
                  <button
                    className="btn btn-outline"
                    type="button"
                    data-testid={`button-edit-reject-${item.code}`}
                    disabled={busy}
                    onClick={() => startEditing(item)}
                  >
                    {item.isActive ? "Edit" : "Edit or reactivate"}
                  </button>
                  {item.isActive && (
                    <button
                      className="btn btn-danger-outline"
                      type="button"
                      data-testid={`button-deactivate-reject-${item.code}`}
                      disabled={busy}
                      onClick={() => {
                        setNotice("");
                        deactivateMutation.mutate(item.code);
                      }}
                    >
                      Hide
                    </button>
                  )}
                </div>
              </article>
            ))}
            {filteredCodes.length === 0 && (
              <p className="muted">No reject codes matched that filter.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

const siteSettingsFormSchema = z.object({
  site_title: z.string().trim().min(1, "Enter a site title.").max(120),
  site_tagline: z.string().trim().max(240),
  peer_bar_text: z.string().trim().min(1, "Enter announcement bar text.").max(1000),
  footer_disclaimer: z.string().trim().min(1, "Enter footer disclaimer text.").max(1000),
  groups_io_url: z
    .string()
    .trim()
    .url("Enter a valid HTTPS Groups.io URL.")
    .max(2048)
    .refine((value) => {
      try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.username && !url.password;
      } catch {
        return false;
      }
    }, "Groups.io URL must use HTTPS."),
  groups_io_label: z.string().trim().max(160),
});

function SiteSettingsPanel() {
  const access = usePartnerAccess();
  const canEdit = Boolean(
    access.data?.verifiedMember && ["moderator", "admin"].includes(access.data.role ?? ""),
  );

  if (access.isLoading) {
    return (
      <section className="card panel stack-gap" aria-live="polite" data-testid="status-site-settings-access">
        <h2>Site presentation</h2>
        <p>Checking moderator access…</p>
      </section>
    );
  }

  if (access.error) {
    const apiError = formatApiError(access.error, "moderator");
    return (
      <section className="card panel stack-gap" aria-labelledby="site-settings-heading">
        <h2 id="site-settings-heading">Site presentation</h2>
        <div className="alert alert-warn" role="alert">
          <strong>Moderator access could not be checked.</strong> {apiError.message}
        </div>
        <button type="button" className="btn btn-outline" onClick={() => void access.refetch()}>
          Retry
        </button>
      </section>
    );
  }

  if (!canEdit) {
    return (
      <section className="card panel stack-gap" aria-labelledby="site-settings-heading">
        <h2 id="site-settings-heading">Site presentation</h2>
        <p>
          Site title, announcement bar, footer text, and the Groups.io link can be changed by
          verified moderators.
        </p>
        <p>{access.data?.message || "Sign in with a verified moderator account to manage these settings."}</p>
        <Link className="btn btn-outline" href="/sign-in">
          Sign in as a moderator
        </Link>
      </section>
    );
  }

  return <SiteSettingsEditor />;
}

function SiteSettingsEditor() {
  const queryClient = useQueryClient();
  const settingsQuery = useGetSiteSettings({
    query: { queryKey: getGetSiteSettingsQueryKey(), staleTime: 0 },
  });
  const updateSettings = useUpdateSiteSettings();
  const [notice, setNotice] = useState("");
  const form = useForm<SiteSettings>({
    resolver: zodResolver(siteSettingsFormSchema),
    defaultValues: {
      site_title: "",
      site_tagline: "",
      peer_bar_text: "",
      footer_disclaimer: "",
      groups_io_url: "",
      groups_io_label: "",
    },
  });

  useEffect(() => {
    if (settingsQuery.data) form.reset(settingsQuery.data);
  }, [settingsQuery.data, form]);

  function saveSettings(settings: SiteSettings) {
    setNotice("");
    updateSettings.mutate(
      { data: settings },
      {
        onSuccess: (saved) => {
          form.reset(saved);
          queryClient.setQueryData(getGetSiteSettingsQueryKey(), saved);
          queryClient.setQueryData<SiteShellData>(["site-shell"], (current) =>
            current ? { ...current, settings: { ...current.settings, ...saved } } : current,
          );
          void queryClient.invalidateQueries({ queryKey: ["site-shell"] });
          void queryClient.invalidateQueries({ queryKey: ["site-bootstrap"] });
          setNotice("Site settings saved. Public pages now use the updated values.");
        },
        onError: (error) => {
          setNotice(formatApiError(error, "moderator").message);
        },
      },
    );
  }

  if (settingsQuery.isLoading) {
    return (
      <section className="card panel stack-gap" aria-live="polite" data-testid="status-site-settings-loading">
        <h2>Site presentation</h2>
        <p>Loading current site settings…</p>
      </section>
    );
  }

  if (settingsQuery.error || !settingsQuery.data) {
    const apiError = formatApiError(settingsQuery.error, "moderator");
    return (
      <section className="card panel stack-gap" aria-labelledby="site-settings-heading">
        <h2 id="site-settings-heading">Site presentation</h2>
        <div className="alert alert-warn" role="alert">
          <strong>{apiError.title}.</strong> {apiError.message}
        </div>
        <button type="button" className="btn btn-outline" onClick={() => void settingsQuery.refetch()}>
          Retry
        </button>
      </section>
    );
  }

  return (
    <section className="card panel stack-gap" aria-labelledby="site-settings-heading">
      <h2 id="site-settings-heading">Site presentation</h2>
      <p className="muted">
        Changes to these settings appear in the site header, announcement bar, and footer.
      </p>
      {notice && (
        <div
          className={`alert ${updateSettings.isError ? "alert-warn" : "alert-info"}`}
          role={updateSettings.isError ? "alert" : "status"}
          aria-live="polite"
          data-testid="status-site-settings-save"
        >
          {notice}
        </div>
      )}
      <Form {...form}>
        <form onSubmit={form.handleSubmit(saveSettings)} noValidate>
          <FormField
            control={form.control}
            name="site_title"
            render={({ field }) => (
              <FormItem className="field">
                <FormLabel className="label">Site title</FormLabel>
                <FormControl>
                  <Input {...field} className="input" maxLength={120} data-testid="input-site-title" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="site_tagline"
            render={({ field }) => (
              <FormItem className="field">
                <FormLabel className="label">Site tagline (optional)</FormLabel>
                <FormControl>
                  <Input {...field} className="input" maxLength={240} data-testid="input-site-tagline" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="peer_bar_text"
            render={({ field }) => (
              <FormItem className="field">
                <FormLabel className="label">Announcement bar</FormLabel>
                <FormControl>
                  <Textarea {...field} className="input" maxLength={1000} data-testid="input-peer-bar-text" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="footer_disclaimer"
            render={({ field }) => (
              <FormItem className="field">
                <FormLabel className="label">Footer disclaimer</FormLabel>
                <FormControl>
                  <Textarea {...field} className="input" maxLength={1000} data-testid="input-footer-disclaimer" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="groups_io_url"
            render={({ field }) => (
              <FormItem className="field">
                <FormLabel className="label">Groups.io URL</FormLabel>
                <FormControl>
                  <Input {...field} className="input" type="url" maxLength={2048} data-testid="input-groups-io-url" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="groups_io_label"
            render={({ field }) => (
              <FormItem className="field">
                <FormLabel className="label">Groups.io link text (optional)</FormLabel>
                <FormControl>
                  <Input {...field} className="input" maxLength={160} data-testid="input-groups-io-label" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <button
            type="submit"
            className="btn"
            disabled={updateSettings.isPending || !form.formState.isDirty}
            data-testid="button-save-site-settings"
          >
            {updateSettings.isPending ? "Saving…" : "Save site settings"}
          </button>
        </form>
      </Form>
    </section>
  );
}

export function AdminPage() {
  const access = usePartnerAccess();
  const canModerate = Boolean(
    access.data?.verifiedMember && ["moderator", "admin"].includes(access.data?.role || ""),
  );
  const { data, isLoading, error, refetch } = useModeratorData(canModerate);

  if (access.isLoading || (canModerate && isLoading)) {
    return (
      <SiteShell>
        <div className="wrap page">
          <div className="card" role="status" aria-live="polite">
            <p>Loading the moderator desk…</p>
          </div>
        </div>
      </SiteShell>
    );
  }

  if (access.error) {
    const accessError = formatApiError(access.error, "moderator");
    return (
      <SiteShell>
        <div className="wrap page">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Moderator desk" }]} />
          <div className="alert alert-warn" role="alert">
            <strong>Moderator access could not be checked.</strong> {accessError.message}
          </div>
          <button type="button" className="btn btn-outline" onClick={() => void access.refetch()}>
            Check access again
          </button>
        </div>
      </SiteShell>
    );
  }

  if (!canModerate) {
    return (
      <SiteShell>
        <div className="wrap page">
          <div className="head-row">
            <h1>Moderator desk</h1>
            <Badge tone="b-amber">Moderator sign-in required</Badge>
          </div>
          <div className="alert alert-info" role="status" data-testid="status-admin-auth-required">
            <strong>Verified moderator access is required.</strong>{" "}
            {access.data?.message ||
              "Sign in with a verified partner moderator account to view unpublished drafts, correction queues, and site settings."}
          </div>
          <p className="stack-gap">
            <Link className="btn" href="/sign-in">
              Sign in
            </Link>
          </p>
        </div>
      </SiteShell>
    );
  }

  if (error || !data) {
    const apiError = formatApiError(error, "moderator");
    return (
      <SiteShell>
        <div className="wrap page">
          <div
            className="alert alert-warn"
            role="alert"
            data-error-code={apiError.code}
          >
            <strong>{apiError.title}.</strong> {apiError.message}
          </div>
          <p className="stack-gap">
            <button type="button" className="btn btn-outline" onClick={() => void refetch()}>
              Retry
            </button>
          </p>
        </div>
      </SiteShell>
    );
  }

  const drafts = data.drafts;
  const reportedCount = data.corrections.filter((item) => item.status === "Reported").length;
  const sourceCheckedCount = data.corrections.filter(
    (item) => item.status === "Source checked",
  ).length;

  return (
    <SiteShell>
      <div className="wrap page">
        <div className="head-row">
          <h1>Moderator desk</h1>
          <Badge tone="b-blue">
            {canModerate ? "Verified moderator" : "Reference view · Sign in to edit"}
          </Badge>
        </div>
        <div className="alert alert-info" data-testid="status-admin-sample-data">
          Verified partner moderators can update site presentation, reorder homepage tasks, manage
          IRS calendar milestones, add or edit e-file reject codes, and approve or reject partner
          event submissions. Guide and publication correction records remain read-only here.
        </div>
        <Link className="admin-events-cta" href="/admin/events/">
          <span><strong>Partner event submissions</strong><small>Open the approval queue for partner calendar events.</small></span>
          <span aria-hidden="true">Review queue →</span>
        </Link>
        <RejectCodeManager />
        <IrsCalendarMilestoneManager />
        <SiteSettingsPanel />
        <section className="card panel stack-gap">
          <h2>Queue summary</h2>
          <ul className="plain">
            <li>
              <a href="#desk-reject-codes">
                Manage e-file reject codes &amp; TaxSlayer fix paths
              </a>
            </li>
            <li>
              <a href="#desk-home-tasks">
                {data.homeTasks.length} homepage{" "}
                {data.homeTasks.length === 1 ? "task" : "tasks"} (first {PRIMARY_HOME_TASK_SLOTS}{" "}
                shown in primary panel)
              </a>
            </li>
            <li>
              <a href="#desk-corrections">
                {reportedCount} reported and {sourceCheckedCount} source-checked publication corrections
              </a>
            </li>
            <li>
              <a href="#desk-drafts">
                {drafts.length} draft {drafts.length === 1 ? "guide" : "guides"} in the reference library
              </a>
            </li>
            <li>
              {data.guidesNeedingReview.length} published{" "}
              {data.guidesNeedingReview.length === 1 ? "guide" : "guides"} due for review
            </li>
          </ul>
        </section>
        <HomeTaskOrderManager
          savedTasks={data.homeTasks}
          canModerate={canModerate}
          accessLoading={access.isLoading}
          accessMessage={access.data?.message || ""}
        />
        <div className="grid grid-2">
          <section className="card panel" id="desk-corrections">
            <h2>Publication corrections</h2>
            <p className="muted">
              Member-submitted reports awaiting source review. This desk displays their status; it
              does not provide correction-review actions.
            </p>
            <ul className="alist">
              {data.corrections.map((item) => (
                <li key={item.id}>
                  <p>
                    <span className="mono">{item.publication}</span> {item.page}:{" "}
                    {plain(item.whatIsWrong)}
                  </p>
                  <Status status={item.status} />
                  <p className="small muted">
                    {item.showOnSite ? "Shown on public site" : "Hidden until verified"} · Reported
                    by {item.reportedBy || "Moderator"}
                    {item.reportedOn ? ` on ${formatDate(item.reportedOn)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
            {data.corrections.length === 0 && <p className="muted">There are no correction reports or published corrections to review.</p>}
          </section>
          <section className="card panel" id="desk-drafts">
            <h2>Draft guides</h2>
            {drafts.length ? (
              <ul className="alist">
                {drafts.map((guide) => {
                  const hasBody = Boolean(
                    guide.summary ||
                      guide.shortAnswer ||
                      guide.sources.length ||
                      guide.sections.length,
                  );
                  return (
                    <li key={guide.slug}>
                      <strong>{guide.title}</strong>
                      <p className="small muted">
                        Tax year {guide.taxYear} returns ·{" "}
                        {hasBody ? "Draft with body content" : "Outline / stub draft"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>No draft guides are stored.</p>
            )}
          </section>
        </div>
        <section className="card panel stack-gap">
          <h2>Guide review dates</h2>
          {data.publishedGuides.map((guide) => (
            <p key={guide.slug}>
              <Link href={`/guides/${guide.slug}/`}>{guide.title}</Link> ·{" "}
              {guide.reviewDue
                ? "Review due"
                : guide.nextReviewOn
                  ? `Next review ${formatDate(guide.nextReviewOn)}`
                  : "No review date set"}
            </p>
          ))}
          {data.publishedGuides.length === 0 && <p className="muted">No published guides are available for review.</p>}
        </section>
        <section className="card panel stack-gap">
          <h2>Reader feedback</h2>
          <div data-testid="status-admin-reader-feedback">
            {data.publishedGuides.map((guide) => (
              <p key={guide.slug}>
                <strong>{guide.title}</strong>: {guide.helpful.yes} yes / {guide.helpful.no} no
              </p>
            ))}
            {data.publishedGuides.length === 0 && <p className="muted">Reader feedback will appear here when published guides receive responses.</p>}
          </div>
        </section>
        <section className="card panel stack-gap" id="desk-topic-signals">
          <h2>Groups.io topic signals</h2>
          <p className="muted">
            Monthly topic counts are calculated from Groups.io subject lines and short summaries.
            The app stores aggregate counts, not member names, email addresses, or raw post text.
            Showing the 20 most recent monthly groups ({data.topicSignals.length} total).
          </p>
          {data.topicSignals.length ? (
            <ul className="alist" data-testid="list-admin-topic-signals">
              {data.topicSignals.slice(0, 20).map((signal) => (
                <li key={`${signal.month}-${signal.topicArea}-${signal.subgroupName}`}>
                  <p>
                    <strong>{signal.month}</strong> · <span className="mono">{signal.topicArea}</span>{" "}
                    ({signal.subgroupName}) — {signal.messages} messages
                  </p>
                  <p className="small muted">
            {signal.formsAndPublicationsNamed} IRS form and publication references ·{" "}
                    {signal.possibleGuideErrors} possible publication error flags
                    {signal.topSubTags?.length ? ` · Tags: ${signal.topSubTags.join(", ")}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No topic signals are available.</p>
          )}
        </section>
        <section className="card panel stack-gap" id="desk-guide-suggestions">
          <h2>Possible guide needs</h2>
          <p className="muted">
            Themes that crossed the monthly discussion threshold ({data.suggestions.length} total;
            showing the latest 15). These are suggestions for review, not approved guides.
          </p>
          {data.suggestions.length ? (
            <ul className="alist" data-testid="list-admin-guide-suggestions">
              {data.suggestions.slice(0, 15).map((suggestion) => (
                <li key={suggestion.id}>
                  <p>
                    <strong>{suggestion.month}</strong> ·{" "}
                    <span className="mono">{suggestion.topicArea}</span> ({suggestion.messageCount}{" "}
                    messages) · <Badge tone="b-blue">{suggestion.status}</Badge>
                  </p>
                  <p className="small muted">
                    {suggestion.namedReferences.length
                      ? `References: ${suggestion.namedReferences.join(", ")}`
                      : "No specific IRS references extracted"}
                    {suggestion.topSubTags.length
                      ? ` · Tags: ${suggestion.topSubTags.join(", ")}`
                      : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No guide suggestions are available.</p>
          )}
        </section>
        <section className="card panel stack-gap">
          <h2>Reference update sources</h2>
          <ul className="plain">
            {data.syncState.map((sync) => (
              <li key={sync.sourceKey}>
                <span className="mono">{sync.sourceKey}</span> ({sync.sourceType}) —{" "}
                {sync.lastStatus}
              </li>
            ))}
            {data.syncState.length === 0 && <li>No reference-source sync records are available.</li>}
          </ul>
        </section>
        <p className="stack-gap">
          <Link href="/admin/sign-in/">Moderator sign-in information</Link>
        </p>
      </div>
    </SiteShell>
  );
}

export function SignInPage() {
  return (
    <SiteShell>
      <div className="wrap page signin-box">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Moderator sign-in" }]} />
        <div className="signin-intro">
          <p className="eyebrow">For trusted editors</p>
          <h1>Moderator sign-in</h1>
          <p className="lead">
            Sign in with the email address subscribed to the Free Tax Prep Roundtable Groups.io
            group. Access is checked against your group membership and moderator role.
          </p>
        </div>
        <section className="signin-info-card">
          <div className="signin-info-mark" aria-hidden="true">FT</div>
          <div>
            <h2>Access for verified moderators</h2>
            <p>
            Once signed in, verified Groups.io moderators and owners can update IRS calendar
              milestones and approve or reject partner event submissions from the moderator desk.
            </p>
            <div className="btn-row">
              <Link className="btn" href="/sign-in">Continue to sign in</Link>
              <Link className="btn btn-outline" href="/admin/events/">Open event review queue</Link>
              <Link className="btn btn-outline" href="/admin/">Open the moderator desk</Link>
            </div>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
