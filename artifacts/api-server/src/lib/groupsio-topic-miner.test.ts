import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GroupsIoApiError,
  aggregateTopicAnalyses,
  analyzeTopicForSignals,
  extractNamedReferences,
  extractSubgroupLabel,
  fetchGroupsIoGroupAndSubgroups,
  fetchGroupsIoTopics,
  lookupGroupsIoMemberRole,
  mapGroupsIoMemberToAppRole,
  parseGroupNameFromUrl,
  scrubPersonalDetails,
} from "./groupsio-topic-miner";

describe("groupsio-topic-miner", () => {
  it("parses group names and subgroup labels from Groups.io URLs", () => {
    assert.equal(parseGroupNameFromUrl("https://taxroundtable.groups.io/g/main"), "taxroundtable");
    assert.equal(
      parseGroupNameFromUrl("https://taxroundtable.groups.io/g/OH"),
      "taxroundtable+OH",
    );
    assert.equal(parseGroupNameFromUrl("https://groups.io/g/taxroundtable"), "taxroundtable");
    assert.equal(parseGroupNameFromUrl("http://taxroundtable.groups.io/g/main"), null);
    assert.equal(extractSubgroupLabel("taxroundtable"), "main");
    assert.equal(extractSubgroupLabel("taxroundtable+OH"), "OH");
  });

  it("maps live-verified Groups.io mod_status and status to app roles", () => {
    assert.equal(
      mapGroupsIoMemberToAppRole({
        mod_status: "sub_modstatus_owner",
        status: "sub_status_normal",
      }),
      "admin",
    );
    assert.equal(
      mapGroupsIoMemberToAppRole({
        mod_status: "sub_modstatus_moderator",
        status: "sub_status_normal",
      }),
      "moderator",
    );
    assert.equal(
      mapGroupsIoMemberToAppRole({
        mod_status: "sub_modstatus_none",
        status: "sub_status_normal",
      }),
      "member",
    );
    assert.equal(
      mapGroupsIoMemberToAppRole({
        mod_status: "sub_modstatus_owner",
        status: "sub_status_banned",
      }),
      null,
    );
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

  it("classifies topics into fixed topic areas and flags possible pub errors", () => {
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

  it("discovers main group and subgroups via getgroup + getsubgroups", async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/api/v1/getgroup")) {
        return new Response(
          JSON.stringify({ id: 49542, name: "taxroundtable", threads_count: 11801 }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          object: "list",
          data: [
            { id: 130964, name: "taxroundtable+OH", threads_count: 0 },
            { id: 131212, name: "taxroundtable+NP", threads_count: 2 },
          ],
        }),
        { status: 200 },
      );
    };

    const { mainGroup, targets } = await fetchGroupsIoGroupAndSubgroups({
      apiKey: "test-owner-key",
      groupName: "taxroundtable",
      fetchImpl: fakeFetch,
      sleepImpl: async () => undefined,
    });

    assert.equal(mainGroup.id, 49542);
    assert.deepEqual(
      targets.map((t) => t.subgroupName),
      ["main", "OH", "NP"],
    );
  });

  it("resolves exact member role via searchmembers without partial-email false positives", async () => {
    const fakeFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          object: "list",
          data: [
            {
              email: "other-owner@example.org",
              mod_status: "sub_modstatus_owner",
              status: "sub_status_normal",
            },
            {
              email: "mod@example.org",
              mod_status: "sub_modstatus_moderator",
              status: "sub_status_normal",
            },
          ],
        }),
        { status: 200 },
      );

    const role = await lookupGroupsIoMemberRole({
      apiKey: "test-owner-key",
      groupId: 49542,
      email: "MOD@example.org",
      fetchImpl: fakeFetch,
      sleepImpl: async () => undefined,
    });
    assert.equal(role, "moderator");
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
          { status: 200 },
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
        { status: 200 },
      );
    };

    const result = await fetchGroupsIoTopics({
      apiKey: "test-key",
      groupId: 49542,
      fetchImpl: fakeFetch,
      sleepImpl: async () => undefined,
    });

    assert.equal(result.pagesFetched, 2);
    assert.equal(result.paginationComplete, true);
    assert.equal(result.topics.length, 2);
    assert.equal(result.lastCursor, "1602");
    assert.match(seenUrls[2], /page_token=1602/);
  });

  it("aggregates monthly signals idempotently and handles structured HTTP 400 errors", async () => {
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
    assert.equal(signals[0].messagesCount, 11);

    const errorFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          object: "error",
          type: "inadequate_permissions",
          extra: "archives_visible required",
        }),
        { status: 400 },
      );

    await assert.rejects(
      () =>
        fetchGroupsIoTopics({
          apiKey: "test-key",
          groupId: 49542,
          fetchImpl: errorFetch,
          sleepImpl: async () => undefined,
        }),
      (err: unknown) => err instanceof GroupsIoApiError && err.errorType === "inadequate_permissions",
    );
  });
});
