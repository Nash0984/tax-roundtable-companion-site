import { formatTopic } from "@/pages/training/format-topic";
import { Check } from "lucide-react";
import { plain, type TrainingStepRecord } from "@/lib/site-data";
import { ResourceList } from "@/pages/training/resource-list";

export function StepCard({
  step,
  number,
  complete,
  onToggle,
  heading: Heading,
}: {
  step: TrainingStepRecord;
  number: number;
  complete: boolean;
  onToggle: () => void;
  heading: "h3" | "h4";
}) {
  return (
    <li className={`training-step${complete ? " is-complete" : ""}`} id={`training-step-${step.id}`}>
      <span className="training-step-number" aria-hidden="true">
        {complete ? <Check size={18} /> : String(number).padStart(2, "0")}
      </span>
      <div className="training-step-content">
        <div className="training-step-meta">
          <span>{step.stageLabel}</span>
          {step.topic && <span>{formatTopic(step.topic)}</span>}
          {step.taxYear && <span>Tax year {step.taxYear}</span>}
        </div>
        <Heading>{plain(step.title)}</Heading>
        {step.description && <p>{plain(step.description)}</p>}
        <ResourceList resources={step.resources} />
        <button
          type="button"
          className="training-check"
          aria-pressed={complete}
          onClick={onToggle}
          data-testid={`button-training-step-${step.id}`}
        >
          {complete ? "Marked complete on this device" : "Mark this step complete"}
        </button>
      </div>
    </li>
  );
}
