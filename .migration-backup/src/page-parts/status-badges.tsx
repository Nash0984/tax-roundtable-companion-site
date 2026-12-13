import type { CorrectionStatus, SharedFileTag } from "@/site-content/site-content-types";
import { FILE_TAG_LABELS } from "@/site-settings/site-settings";

const CORRECTION_BADGE: Record<CorrectionStatus, string> = { Reported: "b-gold", "Source checked": "b-blue", Verified: "b-green" };
const FILE_TAG_BADGE: Record<SharedFileTag, string> = { Evergreen: "b-blue", "Prior tax year": "b-gold", "Coordinator example": "b-gray" };

export function CorrectionStatusBadge({ status }: { status: CorrectionStatus }) {
  return <span className={`badge ${CORRECTION_BADGE[status]}`}>{status}</span>;
}

export function FileTagBadge({ tag }: { tag: SharedFileTag }) {
  return <span className={`badge ${FILE_TAG_BADGE[tag]}`}>{FILE_TAG_LABELS[tag]}</span>;
}

export function Badge({ tone, children }: { tone: "gold" | "blue" | "green" | "gray"; children: string }) {
  return <span className={`badge b-${tone}`}>{children}</span>;
}
