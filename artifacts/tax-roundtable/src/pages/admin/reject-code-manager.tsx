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
  createAdminRejectCode,
  deactivateAdminRejectCode,
  formatApiError,
  formatDate,
  queryClient,
  updateAdminRejectCode,
  useAdminRejectCodes,
  usePartnerAccess,
  type AdminRejectCodeRecord,
  type RejectCodeInput,
} from "@/lib/site-data";
import { isCalendarDate } from "./irs-calendar-milestone-manager";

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

export function RejectCodeManager() {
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
