import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  getGetSiteSettingsQueryKey,
  useGetSiteSettings,
  useUpdateSiteSettings,
  type SiteSettings,
} from "@workspace/api-client-react";
import { Status } from "@/components/content-ui";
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
  formatApiError,
  queryClient,
  usePartnerAccess,
  type SiteShellData,
} from "@/lib/site-data";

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
  jawn_branding_enabled: z.enum(["true", "false"]).optional().default("false"),
});

export function SiteSettingsPanel() {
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
      jawn_branding_enabled: "false",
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
          <FormField
            control={form.control}
            name="jawn_branding_enabled"
            render={({ field }) => (
              <FormItem className="field">
                <div className="checkbox-row" style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
                  <FormControl>
                    <input
                      id="toggle-jawn-branding"
                      type="checkbox"
                      checked={field.value === "true"}
                      onChange={(event) => field.onChange(event.target.checked ? "true" : "false")}
                      data-testid="toggle-jawn-branding"
                      style={{ marginTop: "0.2rem", width: "1.1rem", height: "1.1rem" }}
                    />
                  </FormControl>
                  <div>
                    <FormLabel htmlFor="toggle-jawn-branding" className="label">
                      Show subtle JAWN branding
                    </FormLabel>
                    <p className="muted" style={{ margin: "0.2rem 0 0", fontSize: "0.875rem" }}>
                      Shows “Part of JAWN (Joint Access Welfare Network).” in the footer. Off by default.
                    </p>
                  </div>
                </div>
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
