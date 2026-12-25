import { useId, type ReactNode } from "react";

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: ReactNode;
}

/** One question with one answer, built on native radio buttons. */
export function ChoiceGroup<T extends string>({
  legend,
  hint,
  choices,
  value,
  onChange,
  stacked = false,
}: {
  legend: string;
  hint?: ReactNode;
  choices: readonly Choice<NoInfer<T>>[];
  value: T | null;
  onChange: (value: NoInfer<T>) => void;
  stacked?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="choice-group" aria-describedby={hint ? `${name}-hint` : undefined}>
      <legend>{legend}</legend>
      {hint && (
        <p className="hint" id={`${name}-hint`}>
          {hint}
        </p>
      )}
      <div className={`choice-list${stacked ? " is-stacked" : ""}`}>
        {choices.map((choice) => (
          <label key={choice.value} className="choice">
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            <span>
              {choice.label}
              {choice.hint && <small>{choice.hint}</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
