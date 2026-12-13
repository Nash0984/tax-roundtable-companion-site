import { Link } from "wouter";
import { Badge, Breadcrumbs, SiteShell, Status } from "@/components/content-ui";
import { CONTENT, date, PUBLISHED, plain } from "@/lib/sample-content";

export function AdminPage() {
  const drafts = CONTENT.guides.filter((guide) => guide.status === "draft" && Boolean(guide.summary || guide.shortAnswer || guide.sources.length || guide.sections.length));
  return <SiteShell><div className="wrap page"><div className="head-row"><h1>Moderator desk</h1><Badge tone="b-gray">Read-only sample</Badge></div>
    <div className="alert alert-info" data-testid="status-admin-sample-data">No message data or counts are included in this read-only sample.</div>
    <div className="alert alert-warn"><strong>This is a read-only sample.</strong> No moderation actions, edits, uploads, or account sign-in are enabled.</div>
    <section className="card panel stack-gap"><h2>Sample records</h2><ul className="plain"><li><a href="#desk-corrections">{CONTENT.corrections.filter((item) => item.status === "Source checked").length} source-checked correction examples; none are marked Verified</a></li><li><a href="#desk-drafts">{drafts.length} complete sample draft guides</a></li></ul></section>
    <div className="grid grid-2"><section className="card panel" id="desk-corrections"><h2>Check Pub corrections</h2><p className="muted">These correction rows are sample content, not real reports. Refresh and status controls are unavailable.</p><ul className="alist">{CONTENT.corrections.map((item) => <li key={item.id}><p><span className="mono">{item.publication}</span> {item.page}: {plain(item.whatIsWrong)}</p><Status status={item.status}/><p className="small muted">Sample correction content · not a real report</p><div className="acts"><button className="btn btn-outline" disabled>I checked the IRS source</button><button className="btn" disabled>Mark verified</button></div></li>)}</ul></section>
    <section className="card panel" id="desk-drafts"><h2>Write and publish guides</h2><h3>Drafts</h3>{drafts.length ? <ul className="alist">{drafts.map((guide) => <li key={guide.slug}>{guide.title}<div className="acts"><button className="btn" disabled>Publish guide</button></div></li>)}</ul> : <p>No complete sample drafts are included.</p>}<p>No writing or publishing actions are available.</p></section></div>
     <section className="card panel stack-gap"><h2>Guide review dates</h2>{PUBLISHED.map((guide) => <p key={guide.slug}><Link href={`/guides/${guide.slug}/`}>{guide.title}</Link> · {guide.reviewDue ? "Review due" : guide.nextReviewOn ? `Next review ${date(guide.nextReviewOn)}` : "Review schedule not set in this sample"}</p>)}</section>
    <section className="card panel stack-gap"><h2>Reader feedback</h2><p data-testid="status-admin-reader-feedback">Reader feedback is not recorded in this preview.</p></section>
    <section className="card panel stack-gap"><h2>Add a desk aid or file</h2><p data-testid="status-admin-upload-unavailable">Uploading is unavailable in sample mode. No file is accepted or stored.</p></section>
    <p className="stack-gap"><Link href="/admin/sign-in/">Moderator sign-in information</Link></p>
  </div></SiteShell>;
}

export function SignInPage() {
  return <SiteShell><div className="wrap page signin-box"><Breadcrumbs trail={[{label:"Home",href:"/"},{label:"Moderator sign-in"}]}/><h1>Moderator sign-in</h1><div className="alert alert-info">This copy uses bundled sample content, so authentication is not enabled and there are no accounts to sign in to.</div><p>Review the <Link href="/admin/">read-only sample of the moderator desk</Link>. No sign-in form or user account is available in this sample.</p></div></SiteShell>;
}
