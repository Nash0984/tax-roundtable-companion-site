import { formatTopic } from "@/pages/training/format-topic";
import { ArrowUpRight } from "lucide-react";
import { External, safeHttpsHref } from "@/components/content-ui";
import { plain, type TrainingStepResource } from "@/lib/site-data";

export function ResourceList({
  resources,
  className = "",
}: {
  resources: TrainingStepResource[];
  className?: string;
}) {
  const usable = resources.filter((resource) => Boolean(safeHttpsHref(resource.url)));
  if (!usable.length) return null;
  return (
    <ul className={`training-resources ${className}`}>
      {usable.map((resource) => (
        <li key={resource.id}>
          <span className={`training-source training-source-${resource.sourceType}`}>
            {resource.sourceLabel}
            {resource.taxYear ? ` · Tax year ${resource.taxYear}` : ""}
          </span>
          {resource.topic && <span className="training-resource-topic">{formatTopic(resource.topic)}</span>}
          <External href={resource.url}>
            {plain(resource.title)}
            <ArrowUpRight size={14} aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </External>
          {resource.description && <p>{plain(resource.description)}</p>}
        </li>
      ))}
    </ul>
  );
}
