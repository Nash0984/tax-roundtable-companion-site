// Caps how often the public forms can be sent, so a script cannot use up the site's free
// Google Sheets and Firestore allowances. The counts live in this server's memory only:
// nothing about a reader is stored, and the counts reset when the server restarts.

export interface RequestLimit {
  /** Most posts from one address within the window. */
  perAddress: number;
  /** Most posts from everyone together within the window, on this server. */
  overall: number;
  windowMs: number;
}

interface Window {
  startedAt: number;
  count: number;
}

export class RequestLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly limit: RequestLimit,
    private readonly now: () => number = Date.now,
  ) {}

  /** Counts one post and says whether it is allowed. */
  allow(address: string): boolean {
    const time = this.now();
    if (this.windows.size > 10_000) this.forgetOldWindows(time);
    const overall = this.current("*", time);
    const own = this.current(`address:${address}`, time);
    if (overall.count >= this.limit.overall || own.count >= this.limit.perAddress) return false;
    overall.count += 1;
    own.count += 1;
    return true;
  }

  private current(key: string, time: number): Window {
    const existing = this.windows.get(key);
    if (existing && time - existing.startedAt < this.limit.windowMs) return existing;
    const fresh = { startedAt: time, count: 0 };
    this.windows.set(key, fresh);
    return fresh;
  }

  private forgetOldWindows(time: number) {
    for (const [key, window] of this.windows) if (time - window.startedAt >= this.limit.windowMs) this.windows.delete(key);
  }
}

/**
 * The address a post came from. Cloud Run adds the reader's address to X-Forwarded-For;
 * a sender can put fake addresses in front of it, so the last one is used.
 */
export function senderAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const addresses = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
  return addresses.at(-1) ?? "unknown";
}

const TEN_MINUTES = 10 * 60 * 1000;

/** "Report a correction": a person rarely sends more than a few in ten minutes. */
export const correctionReportLimiter = new RequestLimiter({ perAddress: 5, overall: 60, windowMs: TEN_MINUTES });

/** "Was this guide helpful?": one answer per guide, but a reader may go through many guides. */
export const helpfulAnswerLimiter = new RequestLimiter({ perAddress: 30, overall: 600, windowMs: TEN_MINUTES });

/** The chat: a person may ask many follow-ups in a sitting, and a model answer costs money. */
export const assistantLimiter = new RequestLimiter({ perAddress: 30, overall: 400, windowMs: TEN_MINUTES });
