import { z } from "zod";

const ANALYSIS_TIMEOUT_MS = 2_000;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);
const DetectionResponse = z.object({ contains_person_name: z.boolean() }).strict();

export class PrivacyScreeningUnavailableError extends Error {
  constructor() {
    super("Privacy screening is unavailable.");
    this.name = "PrivacyScreeningUnavailableError";
  }
}

type DetectorFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

function getLocalDetectorEndpoint(rawBaseUrl: string): string {
  try {
    const url = new URL(rawBaseUrl);
    if (
      url.protocol !== "http:" ||
      !LOCAL_HOSTS.has(url.hostname.toLowerCase()) ||
      url.username ||
      url.password ||
      (url.pathname !== "/" && url.pathname !== "")
    ) {
      throw new PrivacyScreeningUnavailableError();
    }
    return new URL("/detect-person-name", url.origin).toString();
  } catch {
    throw new PrivacyScreeningUnavailableError();
  }
}

export function createPresidioPersonNameDetector(
  options: {
    getBaseUrl?: () => string | undefined;
    fetcher?: DetectorFetch;
  } = {},
): (texts: string[]) => Promise<boolean> {
  const getBaseUrl = options.getBaseUrl ?? (() => process.env["PRESIDIO_ANALYZER_URL"]);
  const fetcher =
    options.fetcher ??
    ((input, init) => globalThis.fetch(input, init));

  return async (texts: string[]): Promise<boolean> => {
    const baseUrl = getBaseUrl();
    // No detector is set up here, so the pattern filter that already ran is the only name check.
    // Once an address is set, a detector that fails still blocks the question.
    if (!baseUrl?.trim()) return false;
    const endpoint = getLocalDetectorEndpoint(baseUrl);

    try {
      const response = await fetcher(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ texts }),
        signal: AbortSignal.timeout(ANALYSIS_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new PrivacyScreeningUnavailableError();
      }

      const parsed = DetectionResponse.safeParse(await response.json());
      if (!parsed.success) {
        throw new PrivacyScreeningUnavailableError();
      }
      return parsed.data.contains_person_name;
    } catch {
      throw new PrivacyScreeningUnavailableError();
    }
  };
}

export const assistantPersonNameDetector = {
  detect: createPresidioPersonNameDetector(),
};
