import { ArrowUpRight, Check, CircleHelp, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { plain, type TrainingRoleRecord } from "@/lib/site-data";
import { ResourceList } from "@/pages/training/resource-list";
import { StepCard } from "@/pages/training/step-card";

export function RolePath({
  role,
  completed,
  onToggleStep,
}: {
  role: TrainingRoleRecord;
  completed: string[];
  onToggleStep: (id: string) => void;
}) {
  const roleSteps = role.steps.filter((step) => !step.isUniversal);
  return (
    <article className="training-role-path" aria-labelledby={`role-path-${role.id}`}>
      <header className="training-role-path-head">
        <div>
          <p className="eyebrow">Selected volunteer role</p>
          <h3 id={`role-path-${role.id}`}>{plain(role.title)}</h3>
          <p>{plain(role.duties)}</p>
        </div>
      </header>
      <div className="training-guidance">
        <div>
          <span className="training-guidance-label"><ShieldCheck size={16} /> Certification guidance</span>
          <p>{plain(role.certificationGuidance) || "Check current IRS role guidance and confirm requirements with your site coordinator."}</p>
        </div>
        {role.guideHref && role.guideLabel && (
          <Link href={role.guideHref} className="training-guide-link">
            {plain(role.guideLabel)} <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        )}
      </div>
      <ResourceList resources={role.resources} className="training-role-resources" />
      <h4 className="training-subhead">Learning steps for this role</h4>
      {roleSteps.length ? (
        <ol className="training-step-list">
          {roleSteps.map((step, index) => (
            <StepCard
              heading="h4"
              key={step.id}
              step={step}
              number={index + 1}
              complete={completed.includes(step.id)}
              onToggle={() => onToggleStep(step.id)}
            />
          ))}
        </ol>
      ) : (
        <p className="training-no-steps">No role-specific learning steps are published yet. Check current IRS guidance and confirm your duties with your site coordinator.</p>
      )}
      <p className="training-coordinator-note">
        <CircleHelp size={17} aria-hidden="true" />
        If a task, scope, or certification requirement is unclear, pause and ask your site coordinator.
      </p>
    </article>
  );
}
