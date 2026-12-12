import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ModeratorDesk } from "@/page-parts/moderator-desk";
import { SitePage } from "@/page-parts/site-page";
import { readPageQuery, type PageSearchParams } from "@/page-requests/read-page-query";
import { loadModeratorDeskContent, usesSampleContent } from "@/site-content/load-site-content";

export const metadata: Metadata = { title: "Moderator desk", robots: { index: false, follow: false } };

export default async function ModeratorDeskPage({ searchParams }: { searchParams: PageSearchParams }) {
  // With sample content there are no accounts to sign in to, so the desk is a read-only sample.
  if (usesSampleContent()) {
    const desk = await loadModeratorDeskContent("");
    return (
      <SitePage section="admin">
        <ModeratorDesk desk={desk} readOnly result="" />
      </SitePage>
    );
  }

  const { MODERATOR_SESSION_COOKIE, checkModeratorSession } = await import("@/moderators/moderator-session");
  const session = await checkModeratorSession((await cookies()).get(MODERATOR_SESSION_COOKIE)?.value);
  if (session.kind === "signed-out") redirect("/admin/sign-in/");
  if (session.kind === "not-on-allowlist") {
    return (
      <SitePage section="admin">
        <div className="wrap page">
          <h1>This account is not on the moderator list</h1>
          <p>Ask the site owner to add your Google account to the moderator list.</p>
          <form method="post" action="/api/moderator-session/sign-out/">
            <button className="btn btn-outline" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </SitePage>
    );
  }

  const [desk, query] = await Promise.all([loadModeratorDeskContent(session.moderator.email), readPageQuery(searchParams)]);
  return (
    <SitePage section="admin">
      <ModeratorDesk desk={desk} readOnly={false} result={query.get("result") ?? ""} />
    </SitePage>
  );
}
