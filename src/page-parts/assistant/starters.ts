// Questions a volunteer can start with, grouped by the job they are doing.
// Each one is answered from the approved sources today. Add more as sources are added.

export interface StarterGroup {
  job: string;
  questions: string[];
}

export const STARTER_GROUPS: StarterGroup[] = [
  {
    job: "Look up a number",
    questions: ["What is the 2026 gross income limit for a qualifying relative?", "How much can an early childhood educator deduct for classroom expenses?"],
  },
  {
    job: "Check a rule",
    questions: ["What are the steps to check a qualifying relative?", "Which jobs count as early childhood educators, and how many hours do they need?"],
  },
  {
    job: "Check a Pub",
    questions: ["Is Pub 4012 page C-3 still correct for 2026?", "Does Pub 4491 cover the new early childhood educator deduction?"],
  },
];
