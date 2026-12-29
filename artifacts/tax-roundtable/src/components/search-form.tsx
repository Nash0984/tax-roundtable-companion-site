import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { Search } from "lucide-react";
import {
  containsPersonalDetails,
  TAXPAYER_ID_SEARCH_MESSAGE,
} from "@/privacy/find-taxpayer-id-numbers";

export function SearchForm({
  label = "Search the site",
  defaultValue = "",
  large = false,
}: {
  label?: string;
  defaultValue?: string;
  large?: boolean;
}) {
  const [, setLocation] = useLocation();
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (containsPersonalDetails(value)) {
      setError(TAXPAYER_ID_SEARCH_MESSAGE);
      return;
    }
    setError("");
    setLocation(`/search/?q=${encodeURIComponent(value.trim())}`);
  }
  const id = `search-${label.replace(/\W/g, "").toLowerCase()}`;
  return (
    <search>
      <form className="search" onSubmit={submit}>
        <label className="label label-lg" htmlFor={id}>
          {label}
        </label>
        <div className="search-row">
          <div className="search-field">
            <Search size={21} aria-hidden="true" />
            <input
              data-testid={`input-${id}`}
              id={id}
              className={`input${large ? " input-lg" : ""}`}
              type="search"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError("");
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
              placeholder="CP75, IND-507, mileage or a topic"
              maxLength={120}
            />
          </div>
          <button data-testid={`button-${id}`} className="btn" type="submit">
            Search
          </button>
        </div>
        {error && (
          <p id={`${id}-error`} data-testid="status-search-error" role="alert" className="hint">
            {error}
          </p>
        )}
      </form>
    </search>
  );
}
