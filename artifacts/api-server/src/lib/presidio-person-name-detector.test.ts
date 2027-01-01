import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createPresidioPersonNameDetector,
  PrivacyScreeningUnavailableError,
} from "./presidio-person-name-detector";

describe("Presidio person-name detector client", () => {
  it("sends text only to a loopback detector and returns only its boolean decision", async () => {
    let requestedUrl = "";
    let requestedBody: unknown;
    const detect = createPresidioPersonNameDetector({
      getBaseUrl: () => "http://127.0.0.1:3000",
      fetcher: async (input, init) => {
        requestedUrl = String(input);
        requestedBody = JSON.parse(String(init?.body));
        return new Response(JSON.stringify({ contains_person_name: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    });

    assert.equal(await detect(["Can Jane qualify?", "Tax question history."]), true);
    assert.equal(requestedUrl, "http://127.0.0.1:3000/detect-person-name");
    assert.deepEqual(requestedBody, {
      texts: ["Can Jane qualify?", "Tax question history."],
    });
  });

  it("rejects non-loopback destinations before sending user text", async () => {
    let requestCount = 0;
    const detect = createPresidioPersonNameDetector({
      getBaseUrl: () => "https://example.com",
      fetcher: async () => {
        requestCount += 1;
        return new Response(null, { status: 200 });
      },
    });

    await assert.rejects(detect(["Can Jane qualify?"]), PrivacyScreeningUnavailableError);
    assert.equal(requestCount, 0);
  });

  it("leaves names to the pattern filter only where no detector address is set", async () => {
    let requestCount = 0;
    const fetcher = async () => {
      requestCount += 1;
      return new Response(null, { status: 503 });
    };
    for (const address of [undefined, "", "  "]) {
      const detect = createPresidioPersonNameDetector({ getBaseUrl: () => address, fetcher });
      assert.equal(await detect(["What is the standard deduction?"]), false);
    }
    assert.equal(requestCount, 0);

    const misconfigured = createPresidioPersonNameDetector({ getBaseUrl: () => "not an address", fetcher });
    await assert.rejects(misconfigured(["What is the standard deduction?"]), PrivacyScreeningUnavailableError);
  });

  it("fails closed when the service fails or returns an invalid response", async () => {
    const failedResponse = createPresidioPersonNameDetector({
      getBaseUrl: () => "http://localhost:3000",
      fetcher: async () => new Response("internal service detail", { status: 503 }),
    });
    const malformedResponse = createPresidioPersonNameDetector({
      getBaseUrl: () => "http://localhost:3000",
      fetcher: async () =>
        new Response(JSON.stringify({ contains_person_name: "unknown" }), {
          status: 200,
        }),
    });

    await assert.rejects(failedResponse(["Can Jane qualify?"]), PrivacyScreeningUnavailableError);
    await assert.rejects(
      malformedResponse(["Can Jane qualify?"]),
      PrivacyScreeningUnavailableError,
    );
  });
});
