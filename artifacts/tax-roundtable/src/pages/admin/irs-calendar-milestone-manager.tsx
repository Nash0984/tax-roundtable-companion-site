import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Badge, Status } from "@/components/content-ui";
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
import {
  createIrsCalendarMilestone,
  deactivateIrsCalendarMilestone,
  formatApiError,
  formatDate,
  queryClient,
  updateIrsCalendarMilestone,
  useAdminIrsCalendarMilestones,
  usePartnerAccess,
  type AdminIrsCalendarMilestone,
  type IrsCalendarMilestoneInput,
} from "@/lib/site-data";

const milestoneCategories = [
  ["filing_window", "Filing window"],
  ["information_returns", "Information returns"],
  ["refund_rule", "Refund rule"],
  ["deadline", "Deadline"],
  ["support", "Support"],
  ["review", "Review"],
] as const;

export function isCalendarDate(value: string) {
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

export function IrsCalendarMilestoneManager() {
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
