import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copies a result so it can go in the client's file. Says so only when the copy worked. */
export function CopyNoteButton({ text, label = "Copy note" }: { text: string; label?: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus("idle"), 3000);
  }

  return (
    <button type="button" className="figures-action-btn" onClick={() => void copy()}>
      {status === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      <span aria-live="polite">
        {status === "copied" ? "Copied" : status === "failed" ? "Could not copy" : label}
      </span>
    </button>
  );
}
