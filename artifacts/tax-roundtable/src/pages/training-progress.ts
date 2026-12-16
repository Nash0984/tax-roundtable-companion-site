export function parseCompletedTrainingSteps(value: string | null, validIds: string[]): string[] {
  if (!value) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];

    return [...new Set(parsed)].filter(
      (step): step is string => typeof step === "string" && validIds.includes(step),
    );
  } catch {
    return [];
  }
}

export function toggleCompletedTrainingStep(
  completed: string[],
  step: string,
  orderedIds: string[],
): string[] {
  return completed.includes(step)
    ? completed.filter((item) => item !== step)
    : orderedIds.filter((item) => item === step || completed.includes(item));
}
