import type { Metadata } from "next";
import { Icon } from "@/page-parts/icons";
import { ExternalLink, InlineText } from "@/page-parts/inline-text";
import { Breadcrumbs, SitePage } from "@/page-parts/site-page";
import { FileTagBadge } from "@/page-parts/status-badges";
import { readPageQuery, type PageSearchParams } from "@/page-requests/read-page-query";
import { countLabel } from "@/search/site-search";
import { loadPublicSiteContent } from "@/site-content/load-site-content";
import { FILE_TAG_LABELS, SECTION_NAMES } from "@/site-settings/site-settings";
import type { SharedFile, SharedFileTag, SiteLink } from "@/site-content/site-content-types";

export const metadata: Metadata = { title: SECTION_NAMES.files };

const FILE_TAGS: SharedFileTag[] = ["Evergreen", "Prior tax year", "Coordinator example"];

function describeDownload(file: SharedFile): string {
  let kind = "file";
  if (file.contentType === "application/pdf") kind = "PDF";
  else if (file.contentType.startsWith("text/")) kind = "text file";
  const size = file.sizeBytes >= 1_000_000 ? `${(file.sizeBytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(file.sizeBytes / 1000))} KB`;
  return `${kind}, ${size}`;
}

function LinkItem({ link }: { link: SiteLink }) {
  return link.url ? <ExternalLink href={link.url}>{link.title.replace(/`/g, "")}</ExternalLink> : <InlineText text={link.title} />;
}

export default async function FilesAndLinksPage({ searchParams }: { searchParams: PageSearchParams }) {
  const [content, query] = await Promise.all([loadPublicSiteContent(), readPageQuery(searchParams)]);
  const tagChoice = FILE_TAGS.find((tag) => tag === query.get("tag")) ?? "";
  const shownCount = content.files.filter((file) => !tagChoice || file.tag === tagChoice).length;
  const starterLinks = content.links.filter((link) => link.kind === "starter-link");
  const tools = content.links.filter((link) => link.kind === "tool");

  return (
    <SitePage section="files" contentAsOf={content.contentAsOf}>
      <div className="wrap page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: SECTION_NAMES.files }]} />
        <h1>Forms &amp; desk aids</h1>
        <p className="lead">Desk aids, checklists, tools and links to use at your site.</p>
        <div className="grid grid-2 files-top">
          <div className="card">
            <h2>Start here</h2>
            {starterLinks.some((link) => !link.url) ? <p className="muted">Some links are not added yet.</p> : null}
            <ul className="plain">
              {starterLinks.map((link) => (
                <li key={link.id}>
                  <LinkItem link={link} />
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h2>Tools</h2>
            <ul className="flist">
              {tools.map((tool) => (
                <li className="fitem" key={tool.id}>
                  <span className="f-ic">
                    <Icon name="grid" />
                  </span>
                  <div className="f-body">
                    <h3>
                      <LinkItem link={tool} />
                    </h3>
                    <p>{tool.url ? tool.description : "Link is not added yet."}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="card files-card">
          <div className="head-row">
            <h2>Desk aids and checklists</h2>
          </div>
          <form className="js-file-filter" method="get" action="/files/">
            <fieldset className="seg">
              <legend className="label">Show</legend>
              <div className="seg-opts">
                <label className="seg-opt">
                  <input type="radio" name="tag" value="" defaultChecked={tagChoice === ""} />
                  <span>All</span>
                </label>
                {FILE_TAGS.map((tag) => (
                  <label className="seg-opt" key={tag}>
                    <input type="radio" name="tag" value={tag} defaultChecked={tagChoice === tag} />
                    <span>{FILE_TAG_LABELS[tag]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="btn-row hide-with-script">
              <button className="btn btn-outline btn-sm" type="submit">
                Show matching items
              </button>
            </div>
          </form>
          <p className="result-note" id="file-count" role="status" aria-live="polite">
            {countLabel(shownCount, "item", "items")}
            {tagChoice ? `: ${FILE_TAG_LABELS[tagChoice]}` : ""}.
          </p>
          <ul className="flist">
            {content.files.map((file) => (
              <li
                className="fitem"
                key={file.id}
                hidden={Boolean(tagChoice) && file.tag !== tagChoice}
                data-file=""
                data-file-tag={file.tag}
                data-search-text={`${file.title} ${file.tag} ${file.note}`}
              >
                <span className="f-ic">
                  <Icon name="document" />
                </span>
                <div className="f-body">
                  <h3>
                    {file.hasDownload ? (
                      <a href={`/files/download/${file.id}/`}>
                        {file.title} <span className="sr-only">({describeDownload(file)})</span>
                      </a>
                    ) : (
                      file.title
                    )}
                  </h3>
                  <p>
                    {file.note ? `${file.note}. ` : ""}
                    {file.hasDownload ? describeDownload(file) : "No download attached yet."}
                  </p>
                </div>
                <FileTagBadge tag={file.tag} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </SitePage>
  );
}
