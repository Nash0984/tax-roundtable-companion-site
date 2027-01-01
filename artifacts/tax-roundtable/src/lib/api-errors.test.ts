import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ApiRequestError,
  formatApiError,
  getApiErrorMessage,
  isRetryableApiError,
} from "./api-errors.ts";

describe("formatApiError", () => {
  it("maps PII_BLOCKED to clear privacy guidance", () => {
    const err = new ApiRequestError("raw", 400, "PII_BLOCKED");
    const formatted = formatApiError(err, "errata");
    assert.equal(formatted.code, "PII_BLOCKED");
    assert.equal(formatted.retryable, false);
    assert.match(formatted.title, /privacy/i);
    assert.match(formatted.message, /Automatic checks may miss some details/);
  });

  it("maps INVALID_ERRATA_REPORT with fieldErrors details into readable field names", () => {
    const err = new ApiRequestError("raw", 400, "INVALID_ERRATA_REPORT", {
      fieldErrors: {
        publication: ["Too small"],
        whatIsWrong: ["Too short"],
        primarySourceUrl: ["Primary source URL must be a valid https:// link."],
      },
    });
    const formatted = formatApiError(err, "errata");
    assert.equal(formatted.code, "INVALID_ERRATA_REPORT");
    assert.equal(formatted.retryable, false);
    assert.match(formatted.message, /Publication/);
    assert.match(formatted.message, /What needs review\?/);
    assert.match(formatted.message, /https:\/\//);
  });

  it("maps INVALID_ERRATA_REPORT without details to general field guidance", () => {
    const err = new ApiRequestError("raw", 400, "INVALID_ERRATA_REPORT");
    const formatted = formatApiError(err, "errata");
    assert.match(formatted.message, /at least 2 characters/);
    assert.match(formatted.message, /https:\/\//);
  });

  it("maps GUIDE_NOT_FOUND, INVALID_GUIDE_SLUG, and INVALID_REQUEST_BODY for helpfulness voting", () => {
    const notFound = formatApiError(new ApiRequestError("raw", 404, "GUIDE_NOT_FOUND"), "helpful");
    assert.equal(notFound.retryable, false);
    assert.match(notFound.message, /no longer published/i);

    const badSlug = formatApiError(new ApiRequestError("raw", 400, "INVALID_GUIDE_SLUG"), "helpful");
    assert.equal(badSlug.retryable, false);
    assert.match(badSlug.message, /Tax prep guides/);

    const badBody = formatApiError(new ApiRequestError("raw", 400, "INVALID_REQUEST_BODY"), "helpful");
    assert.equal(badBody.retryable, false);
    assert.match(badBody.message, /Yes or No/);
  });

  it("maps INVALID_QUERY_PARAMETERS to filter reset guidance", () => {
    const formatted = formatApiError(
      new ApiRequestError("raw", 400, "INVALID_QUERY_PARAMETERS"),
      "general",
    );
    assert.equal(formatted.code, "INVALID_QUERY_PARAMETERS");
    assert.equal(formatted.retryable, false);
    assert.match(formatted.message, /Reset your filters/i);
  });

  it("maps DB_NOT_CONFIGURED and DB_ERROR with context-specific copy", () => {
    const unconfiguredBootstrap = formatApiError(
      new ApiRequestError("NEON_DATABASE_URL is not configured", 503, "DB_NOT_CONFIGURED"),
      "bootstrap",
    );
    assert.equal(unconfiguredBootstrap.retryable, false);
    assert.equal(unconfiguredBootstrap.code, "DB_NOT_CONFIGURED");
    assert.match(unconfiguredBootstrap.message, /can't load current tax information/i);

    const dbErrErrata = formatApiError(
      new ApiRequestError("Could not read from Neon", 500, "DB_ERROR"),
      "errata",
    );
    assert.equal(dbErrErrata.retryable, true);
    assert.equal(dbErrErrata.code, "DB_ERROR");
    assert.match(dbErrErrata.message, /Keep your text/i);

    const dbErrBootstrap = formatApiError(
      new ApiRequestError("Could not read from Neon", 500, "DB_ERROR"),
      "bootstrap",
    );
    assert.equal(dbErrBootstrap.retryable, true);
    assert.match(dbErrBootstrap.message, /try again/i);
  });

  it("maps assistant error codes and network errors cleanly", () => {
    const privacy = formatApiError(
      new ApiRequestError("raw", 400, "PRIVACY_BLOCKED"),
      "assistant",
    );
    assert.equal(privacy.retryable, false);
    assert.match(privacy.message, /Automatic checks may miss some details/i);

    const unavailable = formatApiError(
      new ApiRequestError("raw", 503, "PRIVACY_SCREENING_UNAVAILABLE"),
      "assistant",
    );
    assert.equal(unavailable.retryable, true);
    assert.match(unavailable.message, /was not sent to the model/i);

    const network = formatApiError(new TypeError("Failed to fetch"), "bootstrap");
    assert.equal(network.retryable, true);
    assert.equal(network.code, undefined);
    assert.match(network.title, /Could not reach the server/);
  });

  it("falls back to context message for generic HTTP status errors", () => {
    const msg = getApiErrorMessage(
      new ApiRequestError("Request failed with status 502", 502, "API_ERROR"),
      "helpful",
    );
    assert.match(msg, /helpfulness vote was not saved/i);
  });
});

describe("isRetryableApiError", () => {
  it("does not retry DB_NOT_CONFIGURED or 4xx ApiRequestErrors", () => {
    assert.equal(isRetryableApiError(new ApiRequestError("msg", 503, "DB_NOT_CONFIGURED")), false);
    assert.equal(isRetryableApiError(new ApiRequestError("msg", 400, "PII_BLOCKED")), false);
    assert.equal(
      isRetryableApiError(new ApiRequestError("msg", 503, "PRIVACY_SCREENING_UNAVAILABLE")),
      true,
    );
    assert.equal(isRetryableApiError(new ApiRequestError("msg", 404, "GUIDE_NOT_FOUND")), false);
  });

  it("retries DB_ERROR and network failures", () => {
    assert.equal(isRetryableApiError(new ApiRequestError("msg", 500, "DB_ERROR")), true);
    assert.equal(isRetryableApiError(new TypeError("Failed to fetch")), true);
  });
});
