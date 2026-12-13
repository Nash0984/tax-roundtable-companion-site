import type { SourceCard } from "@/assistant/assistant-types";

// Shows an answer's text. [S1] style citations become small numbered buttons that open the
// source. Only plain text is ever rendered, so nothing in an answer can inject markup.

// A citation label. Matches "[S1]" and "[S12]". Rejects "[1]" and "[S]".
// Test it: https://regex101.com/?regex=%28%5C%5BS%5Cd%7B1%2C2%7D%5C%5D%29&flags=g&testString=%5BS1%5D%20and%20%5BS12%5D%20but%20not%20%5B1%5D%20or%20%5BS%5D
const CITATION_SPLIT = /(\[S\d{1,2}\])/g;
// One label on its own. Captures the digits of "[S3]".
// Test it: https://regex101.com/?regex=%5E%5C%5BS%28%5Cd%7B1%2C2%7D%29%5C%5D%24&flags=&testString=%5BS3%5D
const CITATION_LABEL = /^\[S(\d{1,2})\]$/;
// A bullet or numbered list line. Matches "- item" and "2. item". Rejects "item".
// Test it: https://regex101.com/?regex=%5E%28%3F%3A-%7C%5Cd%7B1%2C2%7D%5C.%29%5Cs%2B&flags=&testString=-%20item%0A2.%20item%0Aitem
const LIST_LINE = /^(?:-|\d{1,2}\.)\s+/;
// A blank line between blocks. Matches two or more newlines in a row.
// Test it: https://regex101.com/?regex=%5Cn%7B2%2C%7D&flags=g&testString=one%0A%0Atwo
const BLOCK_BREAK = /\n{2,}/;

export interface AnswerTextProps {
  text: string;
  sources: SourceCard[];
  activeLabel: string | null;
  onOpenSource: (label: string) => void;
}

function Inline({ text, sources, activeLabel, onOpenSource }: AnswerTextProps) {
  return (
    <>
      {text.split(CITATION_SPLIT).map((piece, index) => {
        const label = CITATION_LABEL.exec(piece)?.[1];
        const card = label ? sources.find((source) => source.label === `S${label}`) : undefined;
        if (!label || !card) return piece.startsWith("[S") ? null : <span key={index}>{piece}</span>;
        return (
          <button
            type="button"
            key={index}
            className="cite"
            aria-label={`Source ${label}: ${card.title}${card.heading ? `, ${card.heading}` : ""}`}
            aria-pressed={activeLabel === card.label}
            onClick={() => onOpenSource(card.label)}
          >
            {label}
          </button>
        );
      })}
    </>
  );
}

export function AnswerText(props: AnswerTextProps) {
  const blocks = props.text.split(BLOCK_BREAK).filter((block) => block.trim() !== "");
  return (
    <div className="answer-text">
      {blocks.map((block, index) => {
        const lines = block.split("\n").filter((line) => line.trim() !== "");
        if (lines.every((line) => LIST_LINE.test(line))) {
          const ListTag = /^\d/.test(lines[0] ?? "") ? "ol" : "ul";
          return (
            <ListTag key={index}>
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>
                  <Inline {...props} text={line.replace(LIST_LINE, "")} />
                </li>
              ))}
            </ListTag>
          );
        }
        return (
          <p key={index}>
            <Inline {...props} text={lines.join(" ")} />
          </p>
        );
      })}
    </div>
  );
}
