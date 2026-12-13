import { useState, type FormEvent } from "react";
import { Link, useLocation, useRoute, useSearch } from "wouter";
import { BookOpen, CalendarDays, Check, ChevronRight, FileText, FolderOpen, MessageCircle, Printer, Search, ShieldCheck } from "lucide-react";
import { Badge, Breadcrumbs, External, GuideCard, GuideContent, InlineText, SiteShell, Status } from "@/components/content-ui";
import { CONTENT, date, FILE_TAGS, plain, PUBLISHED, STARTERS, STARTER_LABELS, textMatch, TOPICS, topicName } from "@/lib/sample-content";
import { containsPersonalDetails } from "@/privacy/find-taxpayer-id-numbers";

function verifiedHttpsUrl(value: string | undefined): string {
  if (!value) return "";
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function SearchForm({ label = "Search the site", defaultValue = "", large = false }: { label?: string; defaultValue?: string; large?: boolean }) {
  const [, setLocation] = useLocation();
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (containsPersonalDetails(value)) { setError("Remove any taxpayer ID, email address, or phone number before searching."); return; }
    setError("");
    setLocation(`/search/?q=${encodeURIComponent(value.trim())}`);
  }
  const id = `search-${label.replace(/\W/g, "").toLowerCase()}`;
  return <form className="search" onSubmit={submit}><label className="label label-lg" htmlFor={id}>{label}</label><div className="search-row"><div className="search-field"><Search size={21} aria-hidden="true"/><input data-testid={`input-${id}`} id={id} className={`input${large ? " input-lg" : ""}`} type="search" value={value} onChange={(event) => setValue(event.target.value)} placeholder="Try a form number, topic or Pub page" maxLength={120}/></div><button data-testid={`button-${id}`} className="btn" type="submit">Search</button></div>{error && <p data-testid="status-search-error" role="alert" className="hint">{error}</p>}</form>;
}
export function HomePage() {
  const newest = [...PUBLISHED].sort((a, b) => b.lastReviewedOn.localeCompare(a.lastReviewedOn)).slice(0, 4);
  const tasks = [
    ["Check if we can prepare this return", "/guides/?topic=virtual-diy-and-scope&year=all", Check],
    ["Look up a 2026 number", "/guides/qualifying-relative-gross-income-test/", Search],
    ["Fix an e-file reject", "/guides/?topic=software-and-efile&year=all", FileText],
    ["Check if a Pub page is wrong", "/errata/", BookOpen],
    ["Handle an IRS letter or transcript", "/guides/?topic=notices-transcripts-and-litc&year=all", FileText],
    ["Help a client get an ITIN", "/guides/?topic=itin-caa-and-immigrant-support&year=all", ShieldCheck],
    ["Study for the cert exam", "/guides/?starter=Cert+exam+and+guide+updates&year=all", BookOpen],
    ["Find a form or desk aid", "/files/", FolderOpen],
  ] as const;
  return <SiteShell section="home"><section className="hero"><div className="wrap"><p className="hero-badge"><Badge tone="b-blue">2026 returns · Sample mode</Badge></p><h1>Find the answer for the return in front of you</h1><p className="lead">Short how-to guides from IRS sources, corrections to IRS training pubs, and forms and desk aids for your VITA or TCE site.</p><SearchForm large/><h2 className="tasks-h">What do you need to do right now?</h2><ul className="tasks">{tasks.map(([label, href, Icon]) => <li key={label}><Link data-testid={`link-task-${label.toLowerCase().replace(/\W+/g,"-")}`} className="task" href={href}><span className="task-ic"><Icon size={21}/></span><span>{label}</span><ChevronRight size={18}/></Link></li>)}</ul></div></section>
    <section className="wrap section"><h2>Browse by topic</h2><div className="grid grid-topics">{TOPICS.map((topic) => {const count = PUBLISHED.filter((guide) => guide.topicArea === topic.id).length; return <article className="card topic" key={topic.id}><span className="t-ic"><BookOpen size={22}/></span><h3><Link href={`/guides/?topic=${topic.id}&year=all`}>{topic.name}</Link></h3><p>{topic.description}</p><p className="count" data-testid={`text-topic-count-${topic.id}`}>{count ? `${count} ${count === 1 ? "guide" : "guides"}` : "No guides yet"}</p></article>;})}</div></section>
    <section className="wrap section"><div className="head-row"><h2>Newest how-to guides</h2><Link href="/guides/">See all how-to guides</Link></div><ul className="glist glist-2">{newest.map((guide) => <GuideCard guide={guide} key={guide.slug}/>)}</ul></section>
    <section className="wrap section"><div className="split"><section className="card"><div className="head-row"><h2>Latest Pub corrections</h2><Link href="/errata/">See all Pub corrections</Link></div><ul className="ulist">{CONTENT.corrections.map((item) => <li key={item.id}><span><span className="mono">{item.publication}</span> {item.page}: {plain(item.whatIsWrong)}</span><Status status={item.status}/></li>)}</ul></section><section className="card howto"><h2>Where the answers come from</h2><ul><li>Each published guide is written from IRS sources and links to them.</li><li>Nothing from Groups.io is posted: no messages and no names.</li><li>Correction entries are sample examples, source-checked against cited IRS sources, and not marked Verified.</li></ul></section></div><p className="ask"><MessageCircle size={20}/> Can&apos;t find your answer? <External href="https://taxroundtable.groups.io/g/main">Ask other volunteers on Groups.io</External></p></section></SiteShell>;
}
export function GuideIndexPage() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const rawYear = params.get("year");
  const year = rawYear === "2025" || rawYear === "all" || rawYear === "2026" ? rawYear : "2026";
  const rawTopic = params.get("topic") ?? "";
  const topic = TOPICS.some((item) => item.id === rawTopic) ? rawTopic : "";
  const refs = [...new Set(PUBLISHED.flatMap((guide) => guide.references))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const rawRef = params.get("reference") ?? "";
  const reference = refs.includes(rawRef) ? rawRef : "";
  const rawStarter = params.get("starter") ?? "";
  const starter = STARTERS.includes(rawStarter) ? rawStarter : "";

  function updateFilters(next: { year?: string; topic?: string; reference?: string; starter?: string }) {
    const nextYear = next.year ?? year;
    const nextTopic = next.topic ?? topic;
    const nextRef = next.reference ?? reference;
    const nextStarter = next.starter ?? starter;
    const nextParams = new URLSearchParams();
    if (nextYear && nextYear !== "2026") nextParams.set("year", nextYear);
    if (nextTopic) nextParams.set("topic", nextTopic);
    if (nextRef) nextParams.set("reference", nextRef);
    if (nextStarter) nextParams.set("starter", nextStarter);
    const qs = nextParams.toString();
    setLocation(qs ? `/guides/?${qs}` : "/guides/", { replace: true });
  }

  const shown = PUBLISHED.filter((guide) => (year === "all" || String(guide.taxYear) === year) && (!topic || guide.topicArea === topic) && (!reference || guide.references.includes(reference)) && (!starter || guide.starterSets.includes(starter)));
  const clear = () => setLocation("/guides/", { replace: true });
  return <SiteShell section="guides"><div className="wrap page"><Breadcrumbs trail={[{label:"Home",href:"/"},{label:"How-to guides"}]}/><h1>How-to guides</h1><p className="lead">Each guide answers one question you would ask at the desk. It links to the IRS source and says what to do at your site.</p><div className="browse"><form className="card filter-card" onSubmit={(event) => event.preventDefault()}><h2 className="sr-only">Narrow the guides</h2><div className="filters"><div><label className="label" htmlFor="filter-year">Tax year</label><select data-testid="select-guide-year" id="filter-year" className="input" value={year} onChange={(event) => updateFilters({ year: event.target.value })}><option value="2026">2026 returns</option><option value="2025">2025 returns</option><option value="all">All tax years</option></select></div><div><label className="label" htmlFor="filter-topic">Topic</label><select data-testid="select-guide-topic" id="filter-topic" className="input" value={topic} onChange={(event) => updateFilters({ topic: event.target.value })}><option value="">All topics</option>{TOPICS.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></div><div><label className="label" htmlFor="filter-reference">Form or Pub</label><select data-testid="select-guide-reference" id="filter-reference" className="input" value={reference} onChange={(event) => updateFilters({ reference: event.target.value })}><option value="">All forms and Pubs</option>{refs.map((ref) => <option key={ref}>{ref}</option>)}</select></div></div><p className="label">Start from your situation</p><ul className="chips">{STARTERS.map((item) => <li key={item}><button data-testid={`button-starter-${item.toLowerCase().replace(/\W+/g,"-")}`} type="button" className="chip" aria-pressed={starter === item} onClick={() => updateFilters({ starter: starter === item ? "" : item })}>{STARTER_LABELS[item]}</button></li>)}</ul><p className="hint">Results update as you change a filter.</p><button className="linkbtn" type="button" onClick={clear}>Clear filters</button></form><div className="results"><p className="result-note" role="status" aria-live="polite" data-testid="status-guide-count">{shown.length} {shown.length === 1 ? "guide" : "guides"}.</p>{TOPICS.map((item) => {const group = shown.filter((guide) => guide.topicArea === item.id); return group.length ? <section key={item.id}><h2>{item.name}</h2><ul className="glist">{group.map((guide) => <GuideCard key={guide.slug} guide={guide}/>)}</ul></section> : null;})}{shown.length === 0 && <div className="card no-results-box"><h2>No guides match yet</h2><p>Try another tax year, topic or form.</p><button data-testid="button-clear-guide-filters-empty" className="btn btn-outline" onClick={clear}>Clear filters</button></div>}</div></div></div></SiteShell>;
}
export function GuideDetailPage() {
  const [, params] = useRoute("/guides/:slug/");
  const guide = PUBLISHED.find((item) => item.slug === params?.slug);
  const [thanks, setThanks] = useState("");
  if (!guide) return <NotFoundPage/>;
  return <SiteShell section="guides"><article className="wrap page article"><Breadcrumbs trail={[{label:"Home",href:"/"},{label:"How-to guides",href:"/guides/"},{label:topicName(guide.topicArea),href:`/guides/?topic=${guide.topicArea}&year=all`},{label:guide.title}]}/><h1>{guide.title}</h1><ul className="meta"><li><CalendarDays size={18}/>Tax year {guide.taxYear} returns</li><li><Check size={18}/>Last reviewed {date(guide.lastReviewedOn)}</li>{guide.nextReviewOn && <li>Next review: {new Date(`${guide.nextReviewOn}T12:00:00`).toLocaleDateString("en-US",{month:"long",year:"numeric"})}, when the new Pub 4012 comes out</li>}</ul><GuideContent guide={guide}/><div className="btn-row actions"><Link data-testid="link-guide-print" className="btn btn-outline" href={`/guides/${guide.slug}/print/`}><Printer size={18}/> Print or save PDF</Link></div><section className="helpful"><h2>Was this guide helpful?</h2><div className="btn-row" role="group" aria-label="Was this guide helpful?"><button data-testid="button-helpful-yes" className="btn btn-outline" onClick={() => setThanks("Sample mode: your answer was not recorded.")}>Yes</button><button data-testid="button-helpful-no" className="btn btn-outline" onClick={() => setThanks("Sample mode: your answer was not recorded.")}>No</button></div><p data-testid="status-helpful-response" role="status" aria-live="polite">{thanks}</p><p>Something missing? <External href="https://taxroundtable.groups.io/g/main">Ask other volunteers on Groups.io</External></p></section></article></SiteShell>;
}
export function PrintGuidePage() {
  const [, params] = useRoute("/guides/:slug/print/");
  const guide = PUBLISHED.find((item) => item.slug === params?.slug);
  if (!guide) return <NotFoundPage/>;
  type Block = {kind:"paragraph";text:string}|{kind:"steps";items:string[]}|{kind:"table";columns:string[];rows:string[][]};
  return <SiteShell section="guides"><div className="wrap"><div className="print-ctl"><p><Link href={`/guides/${guide.slug}/`}>Back to guide</Link></p><p className="muted">To save as PDF, use your browser&apos;s Print or Share menu. This page is sized for US Letter paper.</p><button data-testid="button-print" className="btn btn-outline" onClick={() => window.print()}><Printer size={17}/> Print</button></div><article className="sheet"><div className="sh-top"><span>Free Tax Prep Roundtable | Topic guide</span><span>Data as of {date(CONTENT.contentAsOf)}</span></div><h1>{guide.title}</h1><p>Tax year {guide.taxYear} returns | Last reviewed {date(guide.lastReviewedOn)}</p><div className="callout"><p><strong>Short answer:</strong> {plain(guide.shortAnswer)}</p><p><strong>Scope:</strong> {plain(guide.scope)}</p><p><strong>Source:</strong> {plain(guide.sourceLine)}</p><p><strong>At your site:</strong> {plain(guide.atYourSite)}</p></div>{guide.sections.map((section) => <section key={section.heading}><h2>{section.heading}</h2>{(section.blocks as Block[]).map((block,index) => block.kind === "paragraph" ? <p key={index}>{plain(block.text)}</p> : block.kind === "steps" ? <ol key={index}>{block.items.map((item) => <li key={item}>{plain(item)}</li>)}</ol> : <table className="limits" key={index}><thead><tr>{block.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{block.rows.map((row) => <tr key={row.join("|")}>{row.map((cell) => <td key={cell}>{plain(cell)}</td>)}</tr>)}</tbody></table>)}</section>)}<h2>Primary sources</h2><ul className="steps">{guide.sources.map((source) => <li key={source.url}>{source.label}: <span className="url">{source.url}</span></li>)}</ul><div className="sh-foot">Written for VITA and TCE volunteers. Not an official IRS website.</div></article></div></SiteShell>;
}
function guideSearchableText(guide: (typeof PUBLISHED)[number]): string {
  const sectionText = guide.sections.flatMap((section) => [
    section.heading,
    ...section.blocks.map((block) =>
      block.kind === "paragraph"
        ? block.text
        : block.kind === "steps"
          ? block.items.join(" ")
          : `${block.caption} ${block.columns.join(" ")} ${block.rows.flat().join(" ")}`,
    ),
  ]);
  const optionText = (guide.options ?? []).flatMap((option) => [option.title, option.bestFor, option.whatToDo, option.downside]);
  const sourceText = guide.sources.flatMap((source) => [source.label, source.why]);
  return [
    guide.title,
    guide.summary,
    guide.shortAnswer,
    guide.scope,
    guide.sourceLine,
    guide.atYourSite,
    guide.references.join(" "),
    guide.keywords.join(" "),
    ...sectionText,
    ...optionText,
    ...sourceText,
  ].join(" ");
}

export function SiteSearchPage() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const q = (params.get("q") ?? "").trim();
  const year = params.get("year") === "all" ? "all" : "2026";
  const guides = PUBLISHED.filter((guide) => (year === "all" || String(guide.taxYear) === year) && q && textMatch(guideSearchableText(guide), q));
  const corrections = q ? CONTENT.corrections.filter((item) => textMatch(`${item.publication} ${item.page} ${item.alsoAffects} ${item.whatIsWrong} ${item.whatToDoInstead} ${item.primarySources.map((source) => source.label).join(" ")}`, q)) : [];
  const files = q ? CONTENT.files.filter((file) => Boolean(verifiedHttpsUrl(file.externalUrl)) && textMatch(`${file.title} ${file.tag} ${file.note}`, q)) : [];
  const links = q ? CONTENT.links.filter((link) => Boolean(verifiedHttpsUrl(link.url)) && textMatch(`${link.title} ${link.description}`, q)) : [];
  const hits = guides.length + corrections.length + files.length + links.length;
  return <SiteShell><div className="wrap page"><Breadcrumbs trail={[{label:"Home",href:"/"},{label:"Search"}]}/>{!q ? <><h1>Search the site</h1><div className="card"><SearchForm key="empty" label="Search"/></div></> : hits ? <><h1>Search results</h1><div className="alert" data-testid="status-search-results">Results for <strong>{q}</strong>, {year === "all" ? "2026 or 2025 returns" : "2026 returns"}.</div>{guides.length > 0 && <section><h2>How-to guides</h2><ul className="glist">{guides.map((guide) => <GuideCard key={guide.slug} guide={guide}/>)}</ul></section>}{corrections.length > 0 && <section><h2>Pub corrections</h2><div className="card"><ul className="ulist">{corrections.map((item) => <li key={item.id}><span><Link href="/errata/"><span className="mono">{item.publication}</span> {item.page}</Link>: {plain(item.whatIsWrong)}</span><Status status={item.status}/></li>)}</ul></div></section>}{files.length > 0 && <section><h2>Forms &amp; desk aids</h2><ul className="flist">{files.map((file) => {const externalUrl = verifiedHttpsUrl(file.externalUrl); return <li className="fitem" key={file.id}><FileText/><div className="f-body"><h3><External href={externalUrl}>{file.title}</External></h3><p>{file.note}</p></div><Badge tone="b-gray">{file.tag}</Badge></li>;})}</ul></section>}{links.length > 0 && <section><h2>Start here &amp; external links</h2><ul className="flist">{links.map((link) => <li className="fitem" key={link.id}><FolderOpen/><div className="f-body"><h3><External href={link.url}>{plain(link.title)}</External></h3>{link.description && <p>{link.description}</p>}</div></li>)}</ul></section>}<div className="card stack-gap"><SearchForm key={q} label="Search again" defaultValue={q}/></div></> : <><h1>Nothing found for ‘{q}’ in {year === "all" ? "2026 or 2025 returns" : "2026 returns"}.</h1><p className="lead">Try a form number, a Pub page such as C-3, or a reject code such as IND-181-01.</p><Link className="btn btn-outline" href="/errata/">Check Pub corrections</Link><div className="card stack-gap"><SearchForm key={q} label="Search again" defaultValue={q}/></div></>}</div></SiteShell>;
}
export function ErrataPage() {
  const [publication,setPublication] = useState("");
  const [page,setPage] = useState("");
  const [what,setWhat] = useState("");
  const [notice,setNotice] = useState("");
  const corrections = CONTENT.corrections.filter((item) => item.showOnSite);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (containsPersonalDetails(`${publication} ${page} ${what}`)) {
      setNotice("Remove any taxpayer ID, email address, or phone number before previewing.");
      return;
    }
    setNotice("Sample mode: this report was not sent or saved. No moderator will receive it.");
  }
  return <SiteShell section="errata"><div className="wrap page"><Breadcrumbs trail={[{label:"Home",href:"/"},{label:"Pub corrections"}]}/><h1>Pub corrections</h1><p className="lead">Check whether a page in an IRS training pub, such as Pub 4012, is wrong before you rely on it.</p><p>These examples are not reports submitted to this app. Their text was checked against the cited IRS sources, and none are marked Verified.</p><div className="alert alert-warn"><strong>Sample correction examples.</strong> None are marked Verified.</div><p><a className="btn btn-outline" href="#report-correction">Report a Pub error</a></p><div className="tbl-wrap"><table className="tbl stack"><caption>Sample correction examples. None are marked Verified.</caption><thead><tr>{["Pub and page","What is wrong","Do this instead","Status","Verified on","IRS source","Action"].map((value) => <th scope="col" key={value}>{value}</th>)}</tr></thead><tbody>{corrections.map((item) => <tr key={item.id}><td data-label="Pub and page"><span className="mono">{item.publication}</span> {item.page}</td><td data-label="What is wrong"><InlineText text={item.whatIsWrong}/></td><td data-label="Do this instead"><InlineText text={item.whatToDoInstead}/>{item.relatedGuideSlug && <> <Link href={`/guides/${item.relatedGuideSlug}/`}>Read the guide</Link></>}</td><td data-label="Status"><Status status={item.status}/></td><td data-label="Verified on">Not marked Verified</td><td data-label="IRS source"><ul className="srcs">{item.primarySources.map((source) => <li key={source.url}><External href={source.url}>{source.label}</External></li>)}</ul></td><td data-label="Action"><a className="btn btn-outline btn-sm" href="#report-correction" data-testid={`link-report-${item.id}`} onClick={() => {setPublication(item.publication);setPage(item.page);}}>Report a correction</a></td></tr>)}</tbody></table></div><section className="formbox" id="report-correction"><h2>Report a correction</h2><div className="alert alert-info">Read-only sample: this form is for demonstration only. Submissions are not sent, saved, or reviewed.</div>{notice && <p data-testid="status-report-result" role="status" aria-live="polite">{notice}</p>}<form onSubmit={submit}><div className="grid grid-2"><div className="field"><label className="label" htmlFor="report-publication">Which Pub?</label><input data-testid="input-report-publication" className="input" id="report-publication" maxLength={120} required value={publication} onChange={(event) => setPublication(event.target.value)}/></div><div className="field"><label className="label" htmlFor="report-page">Page or tab</label><input data-testid="input-report-page" className="input" id="report-page" maxLength={40} value={page} onChange={(event) => setPage(event.target.value)}/></div></div><div className="field"><label className="label" htmlFor="report-what">What does the Pub get wrong?</label><textarea data-testid="input-report-details" className="input" id="report-what" required maxLength={1500} value={what} onChange={(event) => setWhat(event.target.value)}/><p className="hint">Describe the error only. Never include taxpayer names, SSNs or ITINs.</p></div><div className="field"><label className="label" htmlFor="report-source">IRS source (optional)</label><input data-testid="input-report-source" className="input" id="report-source" type="url" maxLength={500}/></div><button data-testid="button-report-preview" className="btn" type="submit">Preview report behavior</button></form></section></div></SiteShell>;
}
export function FilesPage() {
  const [tag,setTag] = useState(new URLSearchParams(window.location.search).get("tag") ?? "");
  const eligibleFiles = CONTENT.files.filter((file) => {
    const externalUrl = (file as typeof file & { externalUrl?: string }).externalUrl;
    return Boolean(verifiedHttpsUrl(externalUrl));
  });
  const files = eligibleFiles.filter((file) => !tag || file.tag === tag);
  const starter = CONTENT.links.filter((link) => link.kind === "starter-link" && Boolean(link.url));
  const tools = CONTENT.links.filter((link) => link.kind === "tool" && Boolean(link.url));
  return <SiteShell section="files"><div className="wrap page"><Breadcrumbs trail={[{label:"Home",href:"/"},{label:"Forms & desk aids"}]}/><h1>Forms &amp; desk aids</h1><p className="lead">Desk aids, checklists, tools and links to use at your site.</p><div className="alert alert-info">This sample contains bundled records only. External publications link to their source; no copy is stored in this app.</div><div className="grid grid-2 files-top">
    {starter.length > 0 && <section className="card"><h2>Start here</h2><ul className="plain">{starter.map((item) => <li key={item.id}><External href={item.url}>{plain(item.title)}</External>{item.description && <p className="small muted" style={{ marginTop: 4, marginBottom: 0 }}>{item.description}</p>}</li>)}</ul></section>}
    {tools.length > 0 && <section className="card"><h2>Tools</h2><ul className="flist">{tools.map((item) => <li className="fitem" key={item.id}><FolderOpen/><div className="f-body"><h3><External href={item.url}>{plain(item.title)}</External></h3><p>{item.description}</p></div></li>)}</ul></section>}
  </div><section className="card files-card"><h2>Desk aids and checklists</h2><fieldset className="seg"><legend className="label">Show</legend><div className="seg-opts">{["",...FILE_TAGS].map((value) => <label className="seg-opt" key={value || "all"}><input data-testid={`radio-file-tag-${value || "all"}`} type="radio" name="tag" value={value} checked={tag === value} onChange={() => setTag(value)}/><span>{value === "" ? "All" : value === "Evergreen" ? "Works every year" : value}</span></label>)}</div></fieldset><p className="result-note" role="status" data-testid="status-file-count">{files.length} {files.length === 1 ? "item" : "items"}{tag ? `: ${tag}` : ""}.</p>{files.length ? <ul className="flist">{files.map((file) => {
    const externalUrl = verifiedHttpsUrl((file as typeof file & { externalUrl?: string }).externalUrl);
    return <li className="fitem" key={file.id}><span className="f-ic"><FileText/></span><div className="f-body"><h3><a data-testid={`link-external-file-${file.id}`} href={externalUrl} target="_blank" rel="noopener noreferrer">{file.title}<span className="sr-only"> (opens in a new tab)</span></a></h3><p>{file.note && `${file.note}. `}External publication. Opens in a new tab; no copy is stored in this app.</p></div><Badge tone="b-gray">{file.tag}</Badge></li>;
  })}</ul> : <div className="card no-results-box" data-testid="status-files-empty"><p>No eligible records are included.</p></div>}</section></div></SiteShell>;
}
export function NotFoundPage() {
  return <SiteShell><div className="wrap page"><p className="badge b-gray">404 · Not found</p><h1>We could not find that page</h1><p className="lead">The address may be incorrect, or this sample may not include that resource.</p><div className="btn-row"><Link className="btn" href="/">Go to the home page</Link><Link className="btn btn-outline" href="/guides/">Browse guides</Link></div></div></SiteShell>;
}
