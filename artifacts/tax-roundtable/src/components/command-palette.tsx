import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calculator,
  FileText,
  GraduationCap,
  Mail,
  Printer,
  Search,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { useLocation } from "wouter";
import { useAssistantChat } from "@/lib/assistant-context";
import { useSiteData } from "@/lib/site-data";
import { useSearchIndex } from "@/lib/use-search-index";
import { containsPersonalDetails } from "@/privacy/find-taxpayer-id-numbers";
import { groupHits, searchSite, type SearchGroup } from "@/tools/site-search";

interface PaletteItem {
  id: string;
  group: SearchGroup | "Go to" | "Assistant";
  title: string;
  subtitle: string;
  badge?: string;
  href?: string;
  external?: boolean;
  assistantQuestion?: string;
}

const ICONS: Record<PaletteItem["group"], LucideIcon> = {
  "Tax numbers": Calculator,
  "IRS letters and e-file rejects": Mail,
  "Calculators and checks": Calculator,
  "Tax prep guides": BookOpen,
  "Handouts to print": Printer,
  Training: GraduationCap,
  "Corrections to IRS publications": AlertTriangle,
  "Forms and desk aids": FileText,
  Links: FileText,
  "Go to": ArrowRight,
  Assistant: Sparkles,
};
const SHOWN = 12;

/** What the box offers before anyone types. */
const START: PaletteItem[] = [
  { id: "go-figures", title: "Tax numbers", subtitle: "Deductions, credit limits and income limits", href: "/figures/" },
  { id: "go-lookup", title: "IRS letters and e-file rejects", subtitle: "What a letter or reject code means, and what to do", href: "/letters-and-rejects/" },
  { id: "go-credits", title: "Refundable credits check", subtitle: "Who can claim each credit, by SSN and immigration status", href: "/prwora/" },
  { id: "go-tools", title: "Calculators and checks", subtitle: "Dependents, 1099-R pensions, tipped jobs, tips, overtime and more", href: "/tools/" },
  { id: "go-handouts", title: "Handouts to print", subtitle: "One-page sheets for clients and for the tax site", href: "/handouts/" },
  { id: "go-training", title: "Volunteer training", subtitle: "Steps and certification for your role", href: "/training/" },
  { id: "go-calendar", title: "Calendar", subtitle: "Filing deadlines and training events", href: "/calendar/" },
].map((item) => ({ ...item, group: "Go to" as const }));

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
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setQuery("");
      setActiveIndex(0);
      if (!dialog.open) dialog.showModal();
      inputRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback for browsers that lack <dialog closedby="any"> light dismiss.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = dialog.open && isOutside(event);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && dialog.open && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  const trimmed = query.trim();
  const hasPrivacyBlock = trimmed.length > 0 && containsPersonalDetails(trimmed);

  const { index, synonyms, loading, error } = useSearchIndex(data, open);
  const items = useMemo<PaletteItem[]>(() => {
    if (!data || hasPrivacyBlock) return [];
    if (!trimmed) return START;
    if (error) return [];
    const hits = searchSite(index, trimmed, { synonyms, taxYear: data.activeTaxYear });
    const found = groupHits(hits.slice(0, SHOWN)).flatMap(({ hits: group }) =>
      group.map<PaletteItem>((hit) => ({ ...hit, subtitle: hit.summary })),
    );
    if (trimmed.length < 3) return found;
    return [
      ...found,
      ...(hits.length > SHOWN
        ? [
            {
              id: "all-results",
              group: "Go to" as const,
              title: `See all ${hits.length} results`,
              subtitle: "Open the search page",
              href: `/search/?q=${encodeURIComponent(trimmed)}`,
            },
          ]
        : []),
      {
        id: "ask-assistant",
        group: "Assistant",
        title: `Ask the tax law assistant: “${trimmed}”`,
        subtitle: "Answers list their IRS sources",
        assistantQuestion: trimmed,
      },
    ];
  }, [data, error, hasPrivacyBlock, index, synonyms, trimmed]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowDown") {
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
    if (!item.href) return;
    if (item.external) { if (!/^https?:\/\//i.test(item.href)) return; window.open(item.href, "_blank", "noopener,noreferrer"); }
    else setLocation(item.href);
  }

  function renderIcon(item: PaletteItem) {
    const Icon = ICONS[item.group];
    return <Icon size={16} aria-hidden="true" />;
  }

  const activeOptionId = items[activeIndex] ? `cmdk-opt-${items[activeIndex].id}` : undefined;

  return (
    <dialog
      ref={dialogRef}
      className="cmdk-dialog"
      aria-label="Quick jump and search"
      data-testid="dialog-command-palette"
      onClose={() => {
        if (open) onClose();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {open && (
        <>
          <div className="cmdk-input-row">
            <Search size={18} aria-hidden="true" className="cmdk-search-ic" />
            <input
              ref={inputRef}
              id="cmdk-search-input"
              name="q"
              type="search"
              role="combobox"
              aria-expanded="true"
              aria-controls="cmdk-listbox"
              aria-activedescendant={activeOptionId}
              aria-autocomplete="list"
              className="cmdk-input"
              data-testid="input-command-palette"
              placeholder="Letter number, reject code, tax number or a few words"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search the site"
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
          ) : trimmed && error ? (
            <p className="cmdk-empty" role="alert">
              Search data could not be loaded right now. Try again shortly.
            </p>
          ) : trimmed && loading && index.length === 0 ? (
            <p className="cmdk-empty" role="status">
              Loading search index…
            </p>
          ) : items.length === 0 ? (
            <p className="cmdk-empty">Nothing matches. Try fewer words or a form number.</p>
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
        </>
      )}
    </dialog>
  );
}
