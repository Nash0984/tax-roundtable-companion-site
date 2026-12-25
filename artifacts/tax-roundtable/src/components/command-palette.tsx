import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CalendarDays,
  FileText,
  GraduationCap,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useLocation } from "wouter";
import { useAssistantChat } from "@/lib/assistant-context";
import { plain, useSiteData } from "@/lib/site-data";
import { containsPersonalDetails } from "@/privacy/find-taxpayer-id-numbers";

interface PaletteItem {
  id: string;
  group:
    | "Actions"
    | "E-file reject guidance"
    | "Tax figures"
    | "Volunteer guides"
    | "Publication corrections"
    | "IRS publications";
  title: string;
  subtitle: string;
  badge?: string;
  href?: string;
  externalUrl?: string;
  assistantQuestion?: string;
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { data } = useSiteData();
  const { openWithQuestion } = useAssistantChat();
  const [, setLocation] = useLocation();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [open]);

  const trimmed = query.trim();
  const hasPrivacyBlock = trimmed.length > 0 && containsPersonalDetails(trimmed);

  const items = useMemo<PaletteItem[]>(() => {
    if (!data || hasPrivacyBlock) return [];
    const q = trimmed.toLowerCase();
    const out: PaletteItem[] = [];

    if (!q) {
      out.push(
        {
          id: "jump-figures",
          group: "Actions",
          title: `${data.activeTaxYear} Tax Numbers & Limits`,
          subtitle: "Standard deduction, credit limits, and income thresholds",
          badge: "Reference",
          href: "/figures/",
        },
        {
          id: "jump-assistant",
          group: "Actions",
          title: "Open the Tax Law Assistant",
          subtitle: "Ask a question and check cited IRS sources",
          badge: "Q&A",
          href: "/assistant/",
        },
        {
          id: "jump-prwora",
          group: "Actions",
          title: "2026 Refundable Credits Check",
          subtitle: "Who can claim each credit, by SSN and immigration status (T.D. 10064)",
          badge: "Check",
          href: "/prwora/",
        },
        {
          id: "jump-tools",
          group: "Actions",
          title: "Calculators & Intake Checks",
          subtitle: "Car VIN check, Substantial Presence, new 2025–2028 deductions, 530A accounts, and scope check",
          badge: "Tools",
          href: "/tools/",
        },
        {
          id: "jump-training",
          group: "Actions",
          title: "Volunteer Training & Certification",
          subtitle: "Pick your role and see required IRS Link & Learn steps",
          href: "/training/",
        },
        {
          id: "jump-calendar",
          group: "Actions",
          title: "IRS Dates & Training Events",
          subtitle: "Filing deadlines and upcoming partner training sessions",
          href: "/calendar/",
        },
      );
    }

    if (
      q &&
      ("prwora td 10064 schedule 3-a 3a qualified alien citizenship itin refundable ctc eitc aotc".includes(q) ||
        q.includes("prwora") ||
        q.includes("10064") ||
        q.includes("3-a"))
    ) {
      out.push({
        id: "match-prwora",
        group: "Actions",
        title: "2026 Refundable Credits Check",
        subtitle: "Who can claim each credit, by SSN and immigration status (T.D. 10064)",
        badge: "Check",
        href: "/prwora/",
      });
    }

    if (
      q &&
      ("vin vehicle car loan substantial presence spt 1040-nr schedule 1-a tips overtime senior 530a 4547 triage scope".includes(q) ||
        q.includes("vin") ||
        q.includes("530a") ||
        q.includes("1-a") ||
        q.includes("overtime"))
    ) {
      out.push({
        id: "match-tools",
        group: "Actions",
        title: "Calculators & Intake Checks",
        subtitle: "Car VIN check, Substantial Presence, new 2025–2028 deductions, 530A accounts, and scope check",
        badge: "Tools",
        href: "/tools/",
      });
    }

    if (q && "handouts print client letter you owe balance due payment plan w-2 benefits refund".includes(q)) {
      out.push({
        id: "match-handouts",
        group: "Actions",
        title: "Printable Client Handouts",
        subtitle: "Owing tax, checking a W-2, refunds and benefits, and a contact letter",
        badge: "Print",
        href: "/handouts/",
      });
    }

    if (q && "laptop workstation privacy 13715 site readiness".includes(q)) {
      out.push({
        id: "match-site-ops",
        group: "Actions",
        title: "Site Readiness & Laptop Privacy Checks",
        subtitle: "Site-opening checklist and shared laptop privacy check",
        badge: "Check",
        href: "/site-ops/",
      });
    }

    // E-File Reject Codes
    const matchedRejects = (data.rejectCodes ?? [])
      .filter(
        (rc) =>
          !q ||
          rc.code.toLowerCase().includes(q) ||
          rc.title.toLowerCase().includes(q) ||
          rc.category.toLowerCase().includes(q) ||
          rc.taxslayerPath.toLowerCase().includes(q) ||
          rc.summary.toLowerCase().includes(q),
      )
      .slice(0, q ? 5 : 2);

    for (const rc of matchedRejects) {
      out.push({
        id: `reject-${rc.code}`,
        group: "E-file reject guidance",
        title: `${rc.code} — ${rc.title}`,
        subtitle: rc.taxslayerPath || rc.summary.slice(0, 100),
        badge: rc.category,
        href: `/letters-and-rejects/?q=${encodeURIComponent(rc.code)}`,
      });
    }

    // Tax parameters (live dollar/percent figures!)
    const matchedParams = data.parameters
      .filter(
        (p) =>
          !q ||
          p.label.toLowerCase().includes(q) ||
          p.parameterKey.toLowerCase().includes(q) ||
          p.valueText.toLowerCase().includes(q) ||
          p.authorityCitation.toLowerCase().includes(q) ||
          String(p.taxYear).includes(q),
      )
      .sort((a, b) => b.taxYear - a.taxYear)
      .slice(0, q ? 6 : 4);

    for (const p of matchedParams) {
      out.push({
        id: `param-${p.id}`,
        group: "Tax figures",
        title: p.label,
        subtitle: `${p.authorityCitation} · TY ${p.taxYear}`,
        badge: p.valueText,
        href: `/figures/?q=${encodeURIComponent(p.label)}`,
      });
    }

    // Volunteer guides
    const matchedGuides = data.guides
      .filter(
        (g) =>
          !q ||
          plain(g.title).toLowerCase().includes(q) ||
          plain(g.shortAnswer).toLowerCase().includes(q) ||
          plain(g.summary).toLowerCase().includes(q) ||
          g.slug.toLowerCase().includes(q) ||
          (g.keywords ?? []).some((k) => k.toLowerCase().includes(q)),
      )
      .slice(0, q ? 6 : 4);

    for (const g of matchedGuides) {
      out.push({
        id: `guide-${g.slug}`,
        group: "Volunteer guides",
        title: plain(g.title),
        subtitle: plain(g.shortAnswer || g.summary).slice(0, 110),
        href: `/guides/${g.slug}/`,
      });
    }

    // Pub corrections
    const matchedCorrections = data.corrections
      .filter(
        (c) =>
          !q ||
          c.publication.toLowerCase().includes(q) ||
          c.whatIsWrong.toLowerCase().includes(q) ||
          c.whatToDoInstead.toLowerCase().includes(q),
      )
      .slice(0, 3);

    for (const c of matchedCorrections) {
      out.push({
        id: `errata-${c.id}`,
        group: "Publication corrections",
        title: `${c.publication} ${c.page}`,
        subtitle: plain(c.whatToDoInstead).slice(0, 100),
        badge: "Verified fix",
        href: "/errata/",
      });
    }

    // Official IRS publications & forms
    const matchedPubs = data.files
      .filter(
        (f) =>
          !q ||
          f.title.toLowerCase().includes(q) ||
          (f.pubCode ?? "").toLowerCase().includes(q) ||
          f.note.toLowerCase().includes(q),
      )
      .slice(0, q ? 4 : 2);

    for (const f of matchedPubs) {
      out.push({
        id: `pub-${f.id}`,
        group: "IRS publications",
        title: f.pubCode ? `${f.pubCode} — ${f.title}` : f.title,
        subtitle: f.revisionLabel || f.note.slice(0, 90),
        badge: f.taxYear ? `TY ${f.taxYear}` : undefined,
        externalUrl: f.externalUrl,
      });
    }

    // Official IRS & partner links when searching
    if (q) {
      const matchedLinks = data.links
        .filter(
          (l) =>
            l.title.toLowerCase().includes(q) ||
            l.description.toLowerCase().includes(q),
        )
        .slice(0, 3);

      for (const l of matchedLinks) {
        out.push({
          id: `link-${l.id}`,
          group: "IRS publications",
          title: l.title,
          subtitle: l.description.slice(0, 95),
          externalUrl: l.url,
        });
      }
    }

    // Offer Tax Law Assistant after direct instant matches
    if (trimmed.length >= 3) {
      out.push({
        id: "ask-assistant-live",
        group: "Actions",
        title: `Ask the Tax Law Assistant: "${trimmed}"`,
        subtitle: "Get a cited answer from IRS and Roundtable references",
        badge: "AI",
        assistantQuestion: trimmed,
      });
    }

    return out;
  }, [data, hasPrivacyBlock, trimmed]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (event.key === "Enter" && items[activeIndex]) {
        event.preventDefault();
        activate(items[activeIndex]);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, activeIndex]);

  function activate(item: PaletteItem) {
    onClose();
    if (item.assistantQuestion) {
      openWithQuestion(item.assistantQuestion, true);
      return;
    }
    if (item.href) {
      setLocation(item.href);
      return;
    }
    if (item.externalUrl) {
      window.open(item.externalUrl, "_blank", "noopener,noreferrer");
    }
  }

  function renderIcon(item: PaletteItem) {
    if (item.assistantQuestion || item.id === "jump-assistant") return <Sparkles size={16} aria-hidden="true" />;
    if (item.group === "Tax figures" || item.id === "jump-figures") return <Calculator size={16} aria-hidden="true" />;
    if (item.group === "Publication corrections") return <AlertTriangle size={16} aria-hidden="true" />;
    if (item.group === "IRS publications") return <FileText size={16} aria-hidden="true" />;
    if (item.id === "jump-training") return <GraduationCap size={16} aria-hidden="true" />;
    if (item.id === "jump-calendar") return <CalendarDays size={16} aria-hidden="true" />;
    return <BookOpen size={16} aria-hidden="true" />;
  }

  if (!open) return null;
  const activeOptionId = items[activeIndex] ? `cmdk-opt-${items[activeIndex].id}` : undefined;

  return (
    <div
      className="cmdk-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="cmdk-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump and search"
        data-testid="dialog-command-palette"
      >
        <div className="cmdk-input-row">
          <Search size={18} aria-hidden="true" className="cmdk-search-ic" />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-listbox"
            aria-activedescendant={activeOptionId}
            aria-autocomplete="list"
            className="cmdk-input"
            data-testid="input-command-palette"
            placeholder="Find a guide, reject code or figure, or ask a question"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search guides, reject codes, figures and publications, or ask the Tax law assistant"
          />
          <button
            type="button"
            className="chat-icon-btn"
            aria-label="Close quick jump"
            onClick={onClose}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <div className="cmdk-results" id="cmdk-listbox" role="listbox" aria-label="Matching results">
          {hasPrivacyBlock ? (
            <p className="cmdk-empty" role="alert">
              A taxpayer ID, email or phone pattern was detected. Remove personal details before searching.
            </p>
          ) : items.length === 0 ? (
            <p className="cmdk-empty">No matching guides, reject codes, figures or publications. Try another search.</p>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                id={`cmdk-opt-${item.id}`}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`cmdk-item${idx === activeIndex ? " is-active" : ""}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => activate(item)}
              >
                <span className="cmdk-item-ic">{renderIcon(item)}</span>
                <span className="cmdk-item-copy">
                  <span className="cmdk-item-title">{item.title}</span>
                  <span className="cmdk-item-sub">{item.subtitle}</span>
                </span>
                {item.badge && <span className="cmdk-item-badge">{item.badge}</span>}
              </button>
            ))
          )}
        </div>

        <footer className="cmdk-footer">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> navigate · <kbd>Enter</kbd> open · <kbd>Esc</kbd> close
          </span>
          <span>Volunteer references and official source links</span>
        </footer>
      </div>
    </div>
  );
}
