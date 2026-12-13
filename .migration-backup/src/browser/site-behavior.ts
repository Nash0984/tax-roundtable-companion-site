// The site's only browser script. The pages work without it; it adds:
// - the mobile menu button
// - blocking searches and form entries that look like an SSN, ITIN or EIN
// - instant filters on How-to guides and Forms & desk aids
// - search, filters and forms in the demo copy, which has no server
// - sending "Was this guide helpful?" and "Report a correction" without leaving the page
// It uses the same matching rules as the server (src/search/site-search.ts).

import { TAXPAYER_ID_FORM_MESSAGE, TAXPAYER_ID_SEARCH_MESSAGE, containsPersonalDetails, looksLikeTaxpayerIdNumber } from "../privacy/find-taxpayer-id-numbers";
import { countLabel, guideMatchesFilters, readGuideFilters, textMatchesQuery, type GuideFilters } from "../search/site-search";

// With sample content (the demo copy, or "npm run dev:demo") nothing is saved, and the
// browser applies filters and search itself.
const isDemoCopy = document.documentElement.dataset.content === "sample";
const all = <T extends Element>(selector: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(selector));
const one = <T extends Element>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector);

function showAlert(container: Element, tone: "ok" | "warn", message: string) {
  container.replaceChildren();
  const alert = document.createElement("div");
  alert.className = `alert alert-${tone}`;
  const paragraph = document.createElement("p");
  const strong = document.createElement("strong");
  strong.textContent = message;
  paragraph.append(strong);
  alert.append(paragraph);
  container.append(alert);
}

function replaceAddressQuery(params: URLSearchParams) {
  const query = params.toString();
  try {
    const search = query ? "?" + query : "";
    history.replaceState(null, "", location.pathname + search + location.hash);
  } catch {
    // Some browsers do not allow this for pages opened straight from disk. Filtering still works.
  }
}

/* Mobile menu */
function setUpMenu() {
  const button = one<HTMLButtonElement>("#menu-btn");
  const nav = one<HTMLElement>("#site-nav");
  const label = one<HTMLElement>(".menu-txt", button ?? document);
  if (!button || !nav || !label) return;
  const setOpen = (open: boolean) => {
    nav.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
    label.textContent = open ? "Close" : "Menu";
  };
  button.addEventListener("click", () => setOpen(!nav.classList.contains("open")));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && nav.classList.contains("open")) {
      setOpen(false);
      button.focus();
    }
  });
}

/* Search boxes: stop a search that looks like an SSN, ITIN or EIN before it is sent. */
function setUpSearchForms() {
  for (const form of all<HTMLFormElement>(".js-search-form")) {
    const input = one<HTMLInputElement>('input[name="q"]', form);
    const errorBox = one<HTMLElement>(".js-err", form);
    if (!input || !errorBox) continue;
    const hintId = input.id ? `${input.id}-hint` : "";
    const clear = () => {
      errorBox.replaceChildren();
      input.removeAttribute("aria-invalid");
      input.setAttribute("aria-describedby", hintId);
    };
    input.addEventListener("input", () => {
      if (errorBox.textContent && !looksLikeTaxpayerIdNumber(input.value)) clear();
    });
    form.addEventListener("submit", (event) => {
      if (!looksLikeTaxpayerIdNumber(input.value)) return;
      event.preventDefault();
      showAlert(errorBox, "warn", TAXPAYER_ID_SEARCH_MESSAGE);
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", `${errorBox.id} ${hintId}`);
      input.focus();
    });
  }
}

/* How-to guides: filter the list in the page. */
function setUpGuideFilters() {
  const browser = one<HTMLElement>("[data-guide-browser]");
  const form = one<HTMLFormElement>(".js-guide-filters", browser ?? document);
  if (!browser || !form) return;
  const yearSelect = one<HTMLSelectElement>('select[name="year"]', form)!;
  const topicSelect = one<HTMLSelectElement>('select[name="topic"]', form)!;
  const referenceSelect = one<HTMLSelectElement>('select[name="reference"]', form)!;
  const chips = all<HTMLButtonElement>("[data-starter-set]", form);
  const cards = all<HTMLElement>("[data-guide-card]", browser);
  const groups = all<HTMLElement>("[data-topic-group]", browser);
  const countLine = one<HTMLElement>("#guide-count", browser);
  const emptyBox = one<HTMLElement>("[data-guide-empty]", browser);
  const optionValues = (select: HTMLSelectElement) => Array.from(select.options, (option) => option.value).filter(Boolean);
  const allowed = {
    years: optionValues(yearSelect).filter((value) => value !== "all"),
    topics: optionValues(topicSelect),
    references: optionValues(referenceSelect),
    starterSets: chips.map((chip) => chip.dataset.starterSet ?? ""),
  };
  const defaultYear = browser.dataset.defaultYear ?? "";
  let starterSet = chips.find((chip) => chip.getAttribute("aria-pressed") === "true")?.dataset.starterSet ?? "";

  const apply = (filters: GuideFilters) => {
    yearSelect.value = filters.year;
    topicSelect.value = filters.topic;
    referenceSelect.value = filters.reference;
    starterSet = filters.starterSet;
    for (const chip of chips) {
      const pressed = chip.dataset.starterSet === starterSet;
      chip.setAttribute("aria-pressed", String(pressed));
      chip.value = pressed ? "" : (chip.dataset.starterSet ?? "");
    }
    let shown = 0;
    for (const card of cards) {
      const visible = guideMatchesFilters(
        {
          taxYear: Number(card.dataset.taxYear),
          topicArea: card.dataset.topic ?? "",
          references: JSON.parse(card.dataset.references ?? "[]") as string[],
          starterSets: JSON.parse(card.dataset.starterSets ?? "[]") as string[],
        },
        filters,
      );
      card.hidden = !visible;
      if (visible) shown += 1;
    }
    for (const group of groups) group.hidden = all<HTMLElement>("[data-guide-card]", group).every((card) => card.hidden);
    if (countLine) countLine.textContent = `${countLabel(shown, "guide", "guides")}.`;
    if (emptyBox) {
      emptyBox.hidden = shown > 0;
      const topicName = filters.topic ? (topicSelect.selectedOptions[0]?.textContent ?? "") : "";
      let reason = topicName ? "topic" : "other";
      if (filters.starterSet === "State tax law") reason = "starter";
      for (const paragraph of all<HTMLElement>("[data-empty-reason]", emptyBox)) paragraph.hidden = paragraph.dataset.emptyReason !== reason;
      const nameSlot = one<HTMLElement>("[data-empty-topic-name]", emptyBox);
      if (nameSlot) nameSlot.textContent = topicName;
    }
  };

  const filtersFromForm = (): GuideFilters => ({ year: yearSelect.value, topic: topicSelect.value, reference: referenceSelect.value, starterSet });
  const applyAndRemember = () => {
    const filters = filtersFromForm();
    apply(filters);
    const params = new URLSearchParams();
    if (filters.year !== defaultYear) params.set("year", filters.year);
    if (filters.topic) params.set("topic", filters.topic);
    if (filters.reference) params.set("reference", filters.reference);
    if (filters.starterSet) params.set("starter", filters.starterSet);
    replaceAddressQuery(params);
  };

  for (const select of [yearSelect, topicSelect, referenceSelect]) select.addEventListener("change", applyAndRemember);
  for (const chip of chips) {
    chip.addEventListener("click", (event) => {
      event.preventDefault();
      starterSet = starterSet === chip.dataset.starterSet ? "" : (chip.dataset.starterSet ?? "");
      applyAndRemember();
    });
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    applyAndRemember();
  });
  // The demo copy has no server, so the page applies the address's filters itself.
  if (isDemoCopy) apply(readGuideFilters(new URLSearchParams(location.search), allowed, defaultYear));
}

/* Forms & desk aids: filter files by tag. */
function setUpFileFilter() {
  const form = one<HTMLFormElement>(".js-file-filter");
  if (!form) return;
  const files = all<HTMLElement>("[data-file]");
  const countLine = one<HTMLElement>("#file-count");
  const radios = all<HTMLInputElement>('input[name="tag"]', form);
  const apply = (tag: string) => {
    for (const radio of radios) radio.checked = radio.value === tag;
    let shown = 0;
    for (const file of files) {
      file.hidden = Boolean(tag) && file.dataset.fileTag !== tag;
      if (!file.hidden) shown += 1;
    }
    if (countLine) {
      const tagLabel = tag ? (radios.find((radio) => radio.value === tag)?.closest("label")?.textContent ?? tag).trim() : "";
      countLine.textContent = countLabel(shown, "item", "items") + (tagLabel ? ": " + tagLabel : "") + ".";
    }
  };
  for (const radio of radios) {
    radio.addEventListener("change", () => {
      apply(radio.value);
      replaceAddressQuery(radio.value ? new URLSearchParams({ tag: radio.value }) : new URLSearchParams());
    });
  }
  form.addEventListener("submit", (event) => event.preventDefault());
  if (isDemoCopy) {
    const tag = new URLSearchParams(location.search).get("tag") ?? "";
    if (radios.some((radio) => radio.value === tag)) apply(tag);
  }
}

/* Search page in the demo copy: the browser runs the search, since there is no server. */
function setUpDemoSearchPage() {
  const page = one<HTMLElement>("[data-search-page]");
  if (!page || !isDemoCopy) return;
  const params = new URLSearchParams(location.search);
  const rawQuery = (params.get("q") ?? "").trim();
  const defaultYear = page.dataset.defaultYear ?? "";
  const year = params.get("year") === "all" ? "all" : defaultYear;
  const showState = (state: string) => {
    for (const block of all<HTMLElement>("[data-search-state]", page)) block.hidden = block.dataset.searchState !== state;
  };

  if (!rawQuery) return showState("empty");
  if (looksLikeTaxpayerIdNumber(rawQuery)) {
    // Never show the number back. Clear it from the address bar and explain.
    replaceAddressQuery(new URLSearchParams());
    showState("empty");
    const errorBox = one<HTMLElement>("#search-empty-error", page);
    const input = one<HTMLInputElement>("#search-empty", page);
    if (errorBox) showAlert(errorBox, "warn", TAXPAYER_ID_SEARCH_MESSAGE);
    input?.setAttribute("aria-invalid", "true");
    input?.focus();
    return;
  }

  let hits = 0;
  for (const group of all<HTMLElement>("[data-search-group]", page)) {
    let groupHits = 0;
    for (const item of all<HTMLElement>("[data-guide-card], [data-search-item]", group)) {
      const yearMatches = !item.dataset.taxYear || year === "all" || item.dataset.taxYear === year;
      item.hidden = !(yearMatches && textMatchesQuery(item.dataset.searchText ?? "", rawQuery));
      if (!item.hidden) groupHits += 1;
    }
    group.hidden = groupHits === 0;
    hits += groupHits;
  }
  const previousYear = String(Number(defaultYear) - 1);
  const yearsLabel = year === "all" ? `${defaultYear} or ${previousYear} returns` : `${defaultYear} returns`;
  for (const slot of all<HTMLElement>("[data-search-query]", page)) slot.textContent = slot.closest("h1") ? `‘${rawQuery}’` : rawQuery;
  for (const slot of all<HTMLElement>("[data-search-years]", page)) slot.textContent = yearsLabel;
  for (const input of all<HTMLInputElement>('input[name="q"]', page)) input.value = rawQuery;
  const priorYearLink = one<HTMLAnchorElement>("[data-include-prior-year]", page);
  if (priorYearLink) {
    priorYearLink.hidden = year === "all";
    priorYearLink.search = `?${new URLSearchParams({ q: rawQuery, year: "all" }).toString()}`;
  }
  showState(hits > 0 ? "results" : "none");
}

/* "Was this guide helpful?" */
function setUpHelpfulQuestions() {
  for (const form of all<HTMLFormElement>(".js-helpful-form")) {
    const buttons = all<HTMLButtonElement>('button[name="answer"]', form);
    const thanks = one<HTMLElement>(".js-thanks", form);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const pressed = (event.submitter as HTMLButtonElement | null) ?? buttons[0];
      for (const button of buttons) {
        button.setAttribute("aria-pressed", String(button === pressed));
        button.disabled = true;
      }
      if (isDemoCopy) {
        if (thanks) thanks.textContent = "Thanks. This preview does not count answers.";
        return;
      }
      try {
        const response = await fetch(form.action, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answer: pressed.value }),
        });
        if (!response.ok) throw new Error(String(response.status));
        if (thanks) thanks.textContent = "Thanks. We count answers, not names.";
      } catch {
        for (const button of buttons) button.disabled = false;
        if (thanks) thanks.textContent = "Your answer was not counted. Try again in a few minutes.";
      }
    });
  }
}

/* "Report a correction" on Pub corrections. */
function setUpCorrectionReports() {
  const box = one<HTMLElement>(".js-report-box");
  const form = one<HTMLFormElement>(".js-report-form", box ?? document);
  const heading = one<HTMLElement>("#report-heading");
  const result = one<HTMLElement>(".js-report-result");
  const cancel = one<HTMLButtonElement>(".js-report-cancel");
  if (!box || !form || !heading || !result || !cancel) return;
  let opener: HTMLElement | null = null;
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;

  // Keep the form closed until someone asks for it, unless the page shows a result.
  if (!result.textContent && location.hash !== "#report-correction") box.hidden = true;
  cancel.hidden = false;

  const open = (trigger: HTMLElement) => {
    opener = trigger;
    form.reset();
    form.hidden = false;
    result.replaceChildren();
    field("publication").value = trigger.dataset.reportPublication ?? "";
    field("page").value = trigger.dataset.reportPage ?? "";
    box.hidden = false;
    heading.focus();
    box.scrollIntoView({ block: "start" });
  };
  for (const trigger of all<HTMLElement>("[data-open-report]")) {
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      open(trigger);
    });
  }
  cancel.addEventListener("click", () => {
    box.hidden = true;
    if (opener && document.body.contains(opener)) opener.focus();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(["publication", "page", "whatIsWrong", "sourceLink", "website"].map((name) => [name, field(name).value.trim()]));
    if (!values.publication || !values.whatIsWrong) {
      showAlert(result, "warn", "Enter which Pub and what is wrong.");
      (values.publication ? field("whatIsWrong") : field("publication")).focus();
      return;
    }
    if (["publication", "page", "whatIsWrong", "sourceLink"].some((name) => containsPersonalDetails(values[name]))) {
      showAlert(result, "warn", `${TAXPAYER_ID_FORM_MESSAGE} Also remove any email address or phone number.`);
      field("whatIsWrong").focus();
      return;
    }
    if (isDemoCopy) {
      form.hidden = true;
      showAlert(result, "ok", "This preview does not send reports. On the live site, a moderator checks each one against the IRS source.");
      heading.focus();
      return;
    }
    try {
      const response = await fetch(form.action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      const body = (await response.json().catch(() => ({}))) as { result?: string };
      if (body.result === "sent") {
        form.hidden = true;
        showAlert(result, "ok", "Thanks. A moderator will check this against the IRS source.");
      } else if (body.result === "personal-details") {
        showAlert(result, "warn", "This looks like an SSN, ITIN, EIN, email address or phone number. Remove it and send the form again.");
      } else if (body.result === "missing-details") {
        showAlert(result, "warn", "Enter which Pub and what is wrong.");
      } else if (body.result === "too-many") {
        showAlert(result, "warn", "Several reports came from you in a short time. Try again in a few minutes.");
      } else {
        showAlert(result, "warn", "Your correction was not sent. Try again in a few minutes.");
      }
    } catch {
      showAlert(result, "warn", "Your correction was not sent. Try again in a few minutes.");
    }
    heading.focus();
  });
}

setUpMenu();
setUpSearchForms();
setUpGuideFilters();
setUpFileFilter();
setUpDemoSearchPage();
setUpHelpfulQuestions();
setUpCorrectionReports();
