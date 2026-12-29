import { useState } from "react";
import { Link } from "wouter";
import { FolderOpen, Pin, RotateCcw, Search } from "lucide-react";
import {
  Badge,
  Breadcrumbs,
  CollapsibleNotice,
  External,
  PrepReferenceSubnav,
  safeHttpsHref,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { formatDate, plain, type SiteShellData } from "@/lib/site-data";

function FilesPageContent({ data }: { data: SiteShellData }) {
  const [tag, setTag] = useState(new URLSearchParams(window.location.search).get("tag") ?? "");
  const [query, setQuery] = useState("");
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem("roundtable_pinned_files");
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  function togglePin(id: string) {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev];
      try {
        window.localStorage.setItem("roundtable_pinned_files", JSON.stringify(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
  }

  const eligibleFiles = data.files.filter((file) => Boolean(safeHttpsHref(file.externalUrl || "")));
  const fileTags = [...new Set(eligibleFiles.map((file) => file.tag).filter(Boolean))];
  const q = query.trim().toLowerCase();
  const files = eligibleFiles
    .filter((file) => {
      if (tag && file.tag !== tag) return false;
      if (!q) return true;
      return (
        file.title.toLowerCase().includes(q) ||
        (file.note || "").toLowerCase().includes(q) ||
        file.tag.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aPin = pinnedIds.includes(a.id) ? 0 : 1;
      const bPin = pinnedIds.includes(b.id) ? 0 : 1;
      return aPin - bPin;
    });
  const tools = data.links.filter(
    (link) => link.kind === "tool" && Boolean(safeHttpsHref(link.url)),
  );

  return (
    <SiteShell section="guides">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs
            trail={[
              { label: "Home", href: "/" },
              { label: "Tax prep reference", href: "/guides/" },
              { label: "Forms and checklists" },
            ]}
          />
          <p className="eyebrow">Tax prep reference</p>
          <h1>Forms and checklists</h1>
          <p className="lead">
            Official IRS forms, publications, and volunteer checklists linked to their primary
            sources. Pin the items you use most to keep them at the top. Need coordinator or grant
            links? Visit <Link href="/site-ops/">Site operations</Link>.
          </p>
          <PrepReferenceSubnav active="files" />
        </div>
      </section>
      <div className="wrap page section-body">
        <CollapsibleNotice
          tone="info"
          title="Direct IRS links"
          summary="Links open official IRS sources; no local PDF copies"
        >
          <p>
            External IRS publications link directly to their official source; no copy is stored in
            this app.
          </p>
        </CollapsibleNotice>
        {tools.length > 0 && (
          <section className="card files-top">
            <h2>Official directories and tools</h2>
            <ul className="flist">
              {tools.map((item) => (
                <li className="fitem" key={item.id}>
                  <FolderOpen />
                  <div className="f-body">
                    <h3>
                      <External href={item.url}>{plain(item.title)}</External>
                    </h3>
                    <p>{item.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="card files-card">
          <h2>Checklists and worksheets</h2>
          <div className="figures-toolbar" style={{ marginBottom: 14 }}>
            <div className="search-field figures-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                className="input"
                data-testid="input-files-filter"
                placeholder="Filter forms, checklists, or topics"
                aria-label="Filter forms and checklists"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <p className="figures-count" role="status" data-testid="status-file-count">
              {files.length} {files.length === 1 ? "item" : "items"}
              {pinnedIds.length > 0 ? ` · ${pinnedIds.length} pinned` : ""}
            </p>
          </div>
          <fieldset className="seg">
            <legend className="label">Show</legend>
            <div className="seg-opts">
              {["", ...fileTags].map((value) => (
                <label className="seg-opt" key={value || "all"}>
                  <input
                    data-testid={`radio-file-tag-${value || "all"}`}
                    type="radio"
                    name="tag"
                    value={value}
                    checked={tag === value}
                    onChange={() => setTag(value)}
                  />
                  <span>
                    {value === "" ? "All" : value === "Evergreen" ? "Works every year" : value}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {files.length ? (
            <ul className="flist">
              {files.map((file) => {
                const externalUrl = safeHttpsHref(file.externalUrl || "");
                const pinned = pinnedIds.includes(file.id);
                let cleanNote = file.note || "";
                while (cleanNote.endsWith(".")) {
                  cleanNote = cleanNote.slice(0, -1);
                }
                return (
                  <li className={`fitem${pinned ? " is-pinned" : ""}`} key={file.id}>
                    <div className="f-body">
                      <h3>
                        <a
                          data-testid={`link-external-file-${file.id}`}
                          href={externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {file.title}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      </h3>
                      {cleanNote && <p>{cleanNote}.</p>}
                    </div>
                    <div className="f-actions">
                      <Badge tone="b-gray">{file.tag}</Badge>
                      <button
                        type="button"
                        className={`figures-action-btn${pinned ? " is-active" : ""}`}
                        aria-pressed={pinned}
                        onClick={() => togglePin(file.id)}
                        title={pinned ? "Unpin from top" : "Pin to top"}
                      >
                        <Pin size={14} aria-hidden="true" />
                        <span>{pinned ? "Pinned" : "Pin"}</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="card no-results-box" data-testid="status-files-empty">
              <h3>No resources match this filter</h3>
              <p>Try a different keyword or choose “All” to see every checklist and form.</p>
              {(tag || query) && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setTag("");
                    setQuery("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </SiteShell>
  );
}

export function FilesPage() {
  return (
    <SiteDataGate section="guides">{(data) => <FilesPageContent data={data} />}</SiteDataGate>
  );
}
