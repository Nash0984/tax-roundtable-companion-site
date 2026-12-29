import { Check } from "lucide-react";
import { plain, type TrainingRoleRecord } from "@/lib/site-data";

export function RoleCard({
  role,
  selected,
  onToggle,
}: {
  role: TrainingRoleRecord;
  selected: boolean;
  onToggle: () => void;
}) {
  const inputId = `training-role-${role.id}`;
  return (
    <label className={`training-role-option${selected ? " is-selected" : ""}`} htmlFor={inputId}>
      <input
        id={inputId}
        type="checkbox"
        checked={selected}
        onChange={onToggle}
        data-testid={`input-training-role-${role.id}`}
      />
      <span className="training-role-check" aria-hidden="true">{selected ? <Check size={16} /> : null}</span>
      <span className="training-role-copy">
        <strong>{plain(role.title)}</strong>
        <span>{plain(role.duties)}</span>
      </span>
    </label>
  );
}
