import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GroupsIoApiError,
  aggregateTopicAnalyses,
  analyzeTopicForSignals,
  extractNamedReferences,
  fetchGroupsIoTopics,
  parseGroupNameFromUrl,
  scrubPersonalDetails,
} from "./groupsio-topic-miner";

describe("groupsio-topic-miner", () => {
  it("parses group names from Groups.io URLs", () => {
    assert.equal(parseGroupNameFromUrl("https://taxroundtable.groups.io/g/main"), "taxroundtable");
    assert.equal(
      parseGroupNameFromUrl("https://taxroundtable.groups.io/g/coordinators"),
      "taxroundtable+coordinators",
    );
    assert.equal(parseGroupNameFromUrl("https://groups.io/g/taxroundtable"), "taxroundtable");
    assert.equal(parseGroupNameFromUrl("http://taxroundtable.groups.io/g/main"), null);
    assert.equal(parseGroupNameFromUrl("https://example.com/g/main"), null);
  });

  it("scrubs personal details before classification", () => {
    const cleaned = scrubPersonalDetails(
      "Client SSN 123-45-6789 email jane@example.org phone (555) 123-4567 EIN 12-3456789",
    );
    assert.doesNotMatch(cleaned, /123-45-6789/);
    assert.doesNotMatch(cleaned, /jane@example\.org/);
    assert.doesNotMatch(cleaned, /555/);
    assert.doesNotMatch(cleaned, /12-3456789/);
  });

  it("extracts IRS publications, forms, schedules, and e-file reject codes", () => {
    const refs = extractNamedReferences(
      "Pub 4012 page C-3 conflicts with Form 13614-C, Schedule 1, 1099-G, and reject IND-181-01",
    );
    assert.deepEqual(refs, [
      "Form 1099-G",
      "Form 13614-C",
      "IND-181-01",
      "Pub 4012",
      "Schedule 1",
    ]);
  });

  it("classifies topics into fixed topic areas and flags possible pub errors without keeping author names", () => {
    const analyzed = analyzeTopicForSignals({
      id: 99,
      created: "2026-11-15T14:00:00-05:00",
      subject: "Pub 4012 Tab C page C-3 has wrong qualifying relative amount",
      summary: "Link & Learn cert exam question references Pub 4012 error.",
      num_messages: 6,
      hashtags: [{ name: "Pub4012" }, "CertExam"],
    });

    assert.ok(analyzed);
    assert.equal(analyzed.month, "2026-11");
    assert.equal(analyzed.topicArea, "training-cert-and-errata");
    assert.equal(analyzed.messageCount, 6);
    assert.equal(analyzed.possiblePubError, true);
    assert.ok(analyzed.namedReferences.includes("Pub 4012"));
    assert.ok(analyzed.subTags.includes("pub4012"));
  });

  it("aggregates monthly signals idempotently", () => {
    const a1 = analyzeTopicForSignals({
      id: 1,
      created: "2026-11-02T10:00:00Z",
      subject: "TaxSlayer e-file reject IND-181-01",
      summary: "IP PIN reject in TaxSlayer",
      num_messages: 4,
    });
    const a2 = analyzeTopicForSignals({
      id: 2,
      created: "2026-11-10T10:00:00Z",
      subject: "TaxSlayer acknowledgment delayed",
      summary: "E-file status stuck in TaxSlayer",
      num_messages: 7,
    });
    assert.ok(a1 && a2);

    const signals = aggregateTopicAnalyses([a1, a2], "main");
    assert.equal(signals.length, 1);
    assert.equal(signals[0].month, "2026-11");
    assert.equal(signals[0].topicArea, "software-and-efile");
    assert.equal(signals[0].messagesCount, 11);
    assert.equal(signals[0].namedReferencesCount, 1);
  });

  it("paginates completely using opaque next_page_token and retries HTTP 429", async () => {
    const seenUrls: string[] = [];
    let callCount = 0;

    const fakeFetch: typeof fetch = async (input) => {
      callCount += 1;
      const url = String(input);
      seenUrls.push(url);

      if (callCount === 1) {
        return new Response("", { status: 429 });
      }
      if (callCount === 2) {
        return new Response(
          JSON.stringify({
            object: "list",
            total_count: 2,
            has_more: true,
            next_page_token: 1602,
            data: [{ id: 1, created: "2026-11-01T00:00:00Z", subject: "ITIN Form W-7", num_messages: 3 }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          object: "list",
          total_count: 2,
          has_more: false,
          next_page_token: null,
          data: [{ id: 2, created: "2026-11-02T00:00:00Z", subject: "Form 13614-C intake", num_messages: 2 }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const result = await fetchGroupsIoTopics({
      apiKey: "test-key",
      groupName: "taxroundtable",
      fetchImpl: fakeFetch,
      sleepImpl: async () => undefined,
    });

    assert.equal(result.pagesFetched, 2);
    assert.equal(result.paginationComplete, true);
    assert.equal(result.topics.length, 2);
    assert.equal(result.lastCursor, "1602");
    assert.match(seenUrls[2], /page_token=1602/);
  });

  it("branches on Groups.io structured HTTP 400 error types", async () => {
    const fakeFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          object: "error",
          type: "inadequate_permissions",
          extra: "archives_visible required",
        }),
        { status: 400, headers: { "content-type": "application/json" } },
      );

    await assert.rejects(
      () =>
        fetchGroupsIoTopics({
          apiKey: "test-key",
          groupName: "taxroundtable",
          fetchImpl: fakeFetch,
          sleepImpl: async () => undefined,
        }),
      (err: unknown) => {
        assert.ok(err instanceof GroupsIoApiError);
        assert.equal(err.errorType, "inadequate_permissions");
        assert.equal(err.extra, "archives_visible required");
        return true;
      },
    );
  });
});
