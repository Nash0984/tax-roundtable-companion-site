import { Link } from "wouter";
import { SiteShell } from "@/components/content-ui";

export function NotFoundPage() {
  return (
    <SiteShell>
      <div className="wrap page">
        <p className="badge b-gray">404 · Page not found</p>
        <h1>We could not find that page</h1>
        <p className="lead">Check the address, or return to a published volunteer reference.</p>
        <div className="btn-row">
          <Link className="btn" href="/">
            Go to the home page
          </Link>
          <Link className="btn btn-outline" href="/guides/">
            Browse tax prep guides
          </Link>
        </div>
      </div>
    </SiteShell>
  );
}
