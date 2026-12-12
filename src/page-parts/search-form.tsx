import { Icon } from "./icons";

// The site search box. It sends a plain GET request to /search/.
// The browser script (site-behavior.ts) stops a search that looks like an SSN, ITIN or EIN
// before it is sent. The /search/ page checks again on the server.

export function SearchForm({
  inputId,
  label,
  large = false,
  defaultValue = "",
  errorMessage = "",
  hint = "Search by form, publication tab or reject code, such as Schedule 1, C-3 or IND-181-01. Never enter a taxpayer's name, SSN or ITIN.",
}: {
  inputId: string;
  label: string;
  large?: boolean;
  defaultValue?: string;
  errorMessage?: string;
  hint?: string;
}) {
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  return (
    <form className={large ? "js-search-form search" : "js-search-form"} role="search" method="get" action="/search/" noValidate>
      <label className={large ? "label label-lg" : "label"} htmlFor={inputId}>
        {label}
      </label>
      <div className="alert alert-warn js-err" id={errorId} role="alert">
        {errorMessage ? (
          <p>
            <strong>{errorMessage}</strong>
          </p>
        ) : null}
      </div>
      <div className="search-row">
        <div className="search-field">
          <Icon name="search" />
          <input
            className={large ? "input input-lg" : "input"}
            id={inputId}
            type="search"
            name="q"
            defaultValue={defaultValue}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={errorMessage ? true : undefined}
            aria-describedby={errorMessage ? `${errorId} ${hintId}` : hintId}
          />
        </div>
        <button className={large ? "btn btn-lg" : "btn"} type="submit">
          Search
        </button>
      </div>
      <p className="hint hint-ic" id={hintId}>
        <Icon name="lock" />
        <span>{hint}</span>
      </p>
    </form>
  );
}
