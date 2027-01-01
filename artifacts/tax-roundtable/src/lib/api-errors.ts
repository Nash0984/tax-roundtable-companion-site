import {
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
  ASSISTANT_PRIVACY_SCREENING_UNAVAILABLE_MESSAGE,
  PERSONAL_DETAILS_BLOCKED_MESSAGE,
} from "@workspace/api-zod/privacy";

export type ApiErrorCode =
  | "INVALID_QUERY_PARAMETERS"
  | "INVALID_GUIDE_SLUG"
  | "INVALID_REQUEST_BODY"
  | "GUIDE_NOT_FOUND"
  | "INVALID_ERRATA_REPORT"
  | "PII_BLOCKED"
  | "DB_NOT_CONFIGURED"
  | "DB_ERROR"
  | "INVALID_QUESTION"
  | "PRIVACY_BLOCKED"
  | "PRIVACY_SCREENING_UNAVAILABLE"
  | "PAYLOAD_TOO_LARGE"
  | "INVALID_JSON"
  | "BAD_REQUEST"
  | "NOT_FOUND"
  | "INTERNAL_SERVER_ERROR";

export type ApiErrorContext =
  | "bootstrap"
  | "moderator"
  | "errata"
  | "helpful"
  | "assistant"
  | "general";

export interface UserFacingApiError {
  title: string;
  message: string;
  retryable: boolean;
  code?: string;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code = "API_ERROR", details?: unknown) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const ERRATA_FIELD_LABELS: Record<string, string> = {
  publication: "Publication (at least 2 characters)",
  page: "Page or tab (40 characters or fewer)",
  whatIsWrong: "What needs review? (at least 5 characters)",
  primarySourceUrl: "IRS source link (must start with https://)",
};

function formatErrataFieldDetails(details: unknown): string | null {
  if (!details || typeof details !== "object") return null;
  const fieldErrors = (details as { fieldErrors?: unknown }).fieldErrors;
  if (!fieldErrors || typeof fieldErrors !== "object") return null;

  const flagged: string[] = [];
  for (const [field, messages] of Object.entries(fieldErrors as Record<string, unknown>)) {
    if (Array.isArray(messages) && messages.length > 0) {
      flagged.push(ERRATA_FIELD_LABELS[field] ?? field);
    }
  }
  if (flagged.length === 0) return null;
  return `Please check: ${flagged.join("; ")}.`;
}

function isNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error instanceof ApiRequestError) return false;
  return (
    error.name === "TypeError" ||
    /failed to fetch|networkerror|load failed|network request failed/i.test(error.message)
  );
}

export function isRetryableApiError(error: unknown): boolean {
  if (error instanceof ApiRequestError) {
    if (error.code === "DB_NOT_CONFIGURED") return false;
    if (error.code === "PRIVACY_SCREENING_UNAVAILABLE") return true;
    if (error.code === "DB_ERROR" || error.code === "INTERNAL_SERVER_ERROR") return true;
    return error.status >= 500 && error.status !== 503;
  }
  return isNetworkError(error);
}

const DEFAULT_FALLBACKS: Record<ApiErrorContext, { title: string; message: string }> = {
  bootstrap: {
    title: "Could not load reference data",
    message: "The site could not load its live tax reference data right now. Try again in a moment.",
  },
  moderator: {
    title: "Could not load moderator desk",
    message: "The moderator desk could not load its live records right now. Try again in a moment.",
  },
  errata: {
    title: "Could not submit correction report",
    message: "Your correction report was not saved. Keep your text and try submitting again in a moment.",
  },
  helpful: {
    title: "Could not record feedback",
    message: "Your helpfulness vote was not saved. Please try again in a moment.",
  },
  assistant: {
    title: "Assistant request failed",
    message: "Could not reach the assistant right now. Try asking again in a moment.",
  },
  general: {
    title: "Request failed",
    message: "Something went wrong while contacting the server. Try again in a moment.",
  },
};

export function formatApiError(
  error: unknown,
  context: ApiErrorContext = "general",
): UserFacingApiError {
  if (error instanceof ApiRequestError) {
    const code = error.code;

    switch (code) {
      case "PII_BLOCKED":
        return {
          title: "Submission blocked for taxpayer privacy",
          message: PERSONAL_DETAILS_BLOCKED_MESSAGE,
          retryable: false,
          code,
        };

      case "PRIVACY_BLOCKED":
        return {
          title: "Question blocked for taxpayer privacy",
          message: ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
          retryable: false,
          code,
        };

      case "PRIVACY_SCREENING_UNAVAILABLE":
        return {
          title: "Privacy check temporarily unavailable",
          message: ASSISTANT_PRIVACY_SCREENING_UNAVAILABLE_MESSAGE,
          retryable: true,
          code,
        };

      case "INVALID_ERRATA_REPORT": {
        const fieldSummary = formatErrataFieldDetails(error.details);
        return {
          title: "Check the report fields",
          message:
            fieldSummary ??
            "Please name the publication (at least 2 characters), describe what is wrong (at least 5 characters), and make sure any IRS source link starts with https://.",
          retryable: false,
          code,
        };
      }

      case "GUIDE_NOT_FOUND":
        return {
          title: "Guide is no longer available",
          message:
            context === "helpful"
              ? "This guide is no longer published or has been moved, so your feedback could not be recorded. Refresh the page to load the latest guides."
              : "The requested guide could not be found. It may have been unpublished or moved.",
          retryable: false,
          code,
        };

      case "INVALID_GUIDE_SLUG":
        return {
          title: "Invalid guide link",
          message:
            "This guide link is not valid, so your feedback could not be recorded. Return to Tax prep guides and open the guide again.",
          retryable: false,
          code,
        };

      case "INVALID_REQUEST_BODY":
        return {
          title:
            context === "helpful" ? "Feedback could not be processed" : "Invalid submission data",
          message:
            context === "helpful"
              ? "Your feedback request was not formatted as expected. Reload the page and try clicking Yes or No again."
              : "Some submitted information was not in the expected format. Check your entries and try again.",
          retryable: false,
          code,
        };

      case "INVALID_QUERY_PARAMETERS":
        return {
          title: "Invalid filter parameters",
          message:
            "One or more filter values (such as tax year or jurisdiction) are not valid. Reset your filters and try again.",
          retryable: false,
          code,
        };

      case "INVALID_QUESTION":
        return {
          title: "Check your question",
          message: "Enter a question between 2 and 1,500 characters before asking the assistant.",
          retryable: false,
          code,
        };

      case "DB_NOT_CONFIGURED": {
        const messageByContext: Record<ApiErrorContext, string> = {
          bootstrap:
            "We can't load current tax information. Try again later or tell your site coordinator.",
          moderator:
            "Current moderator records are not available yet. Contact a site administrator.",
          errata:
            "Your report could not be saved because the reference service is not available. Contact a site administrator.",
          helpful:
            "Your feedback could not be saved because the reference service is not available.",
          assistant:
            "The assistant cannot check current tax references because the reference service is not available.",
          general:
            "We can't load current tax information. Try again later or tell your site coordinator.",
        };
        return {
          title: "Tax reference is unavailable",
          message: messageByContext[context],
          retryable: false,
          code,
        };
      }

      case "DB_ERROR": {
        const titleByContext: Record<ApiErrorContext, string> = {
          bootstrap: "Current reference information is temporarily unavailable",
          moderator: "Moderator desk is temporarily unavailable",
          errata: "Could not save correction report right now",
          helpful: "Could not save feedback right now",
          assistant: "Current reference information is temporarily unavailable",
          general: "Current reference information is temporarily unavailable",
        };
        const messageByContext: Record<ApiErrorContext, string> = {
          bootstrap:
            "The current reference information could not be loaded. Wait a moment and try again.",
          moderator:
            "The moderator desk could not load its current reference information. Wait a moment and try again.",
          errata:
            "Your report was not saved. Keep your text and try submitting again in a moment.",
          helpful:
            "Your feedback was not saved. Try again in a moment.",
          assistant:
            "The assistant could not load current reference information. Try again in a moment.",
          general:
            "The reference service is temporarily unavailable. Wait a moment and try again.",
        };
        return {
          title: titleByContext[context],
          message: messageByContext[context],
          retryable: true,
          code,
        };
      }

      case "PAYLOAD_TOO_LARGE":
        return {
          title: "Submission is too large",
          message: "Your submission exceeds the size limit. Shorten the text and try again.",
          retryable: false,
          code,
        };

      case "INVALID_JSON":
      case "BAD_REQUEST":
        return {
          title: "Request could not be read",
          message: "The server could not read that request. Reload the page and try again.",
          retryable: false,
          code,
        };

      case "NOT_FOUND":
        return {
          title: "Requested resource not found",
          message: "The requested service or record could not be found. Refresh the page and try again.",
          retryable: false,
          code,
        };

      case "INTERNAL_SERVER_ERROR":
        return {
          title: "Unexpected server error",
          message: "Something went wrong on the server. Wait a moment and try again.",
          retryable: true,
          code,
        };

      default: {
        const fallback = DEFAULT_FALLBACKS[context];
        const isGenericStatusMessage = /^Request failed with status \d+$/i.test(error.message);
        return {
          title: fallback.title,
          message:
            error.message && !isGenericStatusMessage ? error.message : fallback.message,
          retryable: error.status >= 500,
          code: code !== "API_ERROR" ? code : undefined,
        };
      }
    }
  }

  if (isNetworkError(error)) {
    const networkMessageByContext: Record<ApiErrorContext, string> = {
      bootstrap:
        "Could not reach the server to load live reference data. Check your connection and select Retry.",
      moderator:
        "Could not reach the server to load the moderator desk. Check your connection and select Retry.",
      errata:
        "Could not reach the server to submit your report. Keep your text, check your connection, and try again.",
      helpful:
        "Could not reach the server to save your feedback. Check your connection and try again.",
      assistant:
        "Could not reach the assistant server. Check your connection and try again in a moment.",
      general:
        "Could not reach the server. Check your connection and try again in a moment.",
    };
    return {
      title: "Could not reach the server",
      message: networkMessageByContext[context],
      retryable: true,
    };
  }

  const fallback = DEFAULT_FALLBACKS[context];
  if (error instanceof Error && error.message.trim()) {
    return {
      title: fallback.title,
      message: error.message,
      retryable: true,
    };
  }

  return {
    title: fallback.title,
    message: fallback.message,
    retryable: true,
  };
}

export function getApiErrorMessage(
  error: unknown,
  context: ApiErrorContext = "general",
): string {
  return formatApiError(error, context).message;
}
