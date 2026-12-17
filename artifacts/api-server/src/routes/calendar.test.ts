import assert from "node:assert/strict";
import { describe, it } from "node:test";
import express from "express";
import type { AddressInfo } from "node:net";
import { createCalendarRouter } from "./calendar";
import { extractEmailDomain, type PartnerAuthDeps } from "../lib/partner-auth";

type MockPoolQuery = (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number }>;

async function withServer(
  query: MockPoolQuery,
  authDeps: PartnerAuthDeps | undefined,
  run: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use(
    "/api",
    createCalendarRouter({
      getPool: () => ({ query }) as never,
      authDeps,
    }),
  );

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

describe("extractEmailDomain", () => {
  it("normalizes valid domains and rejects invalid emails", () => {
    assert.equal(extractEmailDomain("Partner@CodeForAmerica.ORG"), "codeforamerica.org");
    assert.equal(extractEmailDomain("not-an-email"), null);
    assert.equal(extractEmailDomain("bad@localhost"), null);
  });
});

describe("calendar and partner event routes", () => {
  it("GET /api/calendar returns only approved events and never leaks submitter IDs", async () => {
    const query: MockPoolQuery = async (sql) => {
      if (sql.includes("FROM tax_seasons")) {
        return {
          rowCount: 1,
          rows: [
            {
              tax_year: 2026,
              filing_season_year: 2027,
              is_active: true,
              season_opens_on: "2027-01-25",
              filing_deadline_on: "2027-04-15",
              annual_review_on: "2026-11-01",
              notes: "Standard filing season.",
            },
          ],
        };
      }
      if (sql.includes("FROM irs_calendar_milestones")) {
        return {
          rowCount: 2,
          rows: [
            {
              id: "ty2026-w2-1099-nec-due",
              tax_year: 2026,
              title: "Employers furnish Form W-2 and Form 1099-NEC",
              milestone_date: "2027-02-01",
              date_display: "",
              category: "information_returns",
              description: "Deadline to furnish 2026 wage and nonemployee compensation statements.",
              source_label: "Pub. 509 (2027)",
              source_url: "https://www.irs.gov/publications/p509",
              verified_on: "2026-12-16",
              sort_order: 20,
            },
            {
              id: "ty2026-path-act-refund-hold",
              tax_year: 2026,
              title: "PATH Act EITC and ACTC refund hold lifts",
              milestone_date: "2027-02-15",
              date_display: "After Feb 15, 2027",
              category: "refund_rule",
              description: "Statutory hold for returns claiming EITC or ACTC.",
              source_label: "IRS Refund Timing (PATH Act)",
              source_url: "https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/when-to-expect-your-refund-if-you-claimed-the-earned-income-tax-credit-or-additional-child-tax-credit",
              verified_on: "2026-12-16",
              sort_order: 30,
            },
          ],
        };
      }
      if (sql.includes("FROM partner_events")) {
        assert.match(sql, /WHERE event\.status = 'approved'/);
        return {
          rowCount: 1,
          rows: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              title: "National EITC Policy Briefing",
              organization_name: "Code for America",
              organization_domain: "codeforamerica.org",
              description: "A national partner briefing on filing-season EITC policy changes.",
              starts_at: "2027-02-10T18:00:00.000Z",
              ends_at: "2027-02-10T19:00:00.000Z",
              time_zone: "America/New_York",
              event_format: "online",
              location: "",
              event_url: "https://codeforamerica.org/events/eitc-briefing",
              status: "approved",
              submitter_user_id: "user_secret_123",
              created_at: "2027-01-05T12:00:00.000Z",
              reviewed_at: "2027-01-06T12:00:00.000Z",
            },
          ],
        };
      }
      if (sql.includes("FROM site_links")) {
        return {
          rowCount: 1,
          rows: [{ url: "https://freetaxassistance.for.irs.gov/s/sitelocator" }],
        };
      }
      return { rowCount: 0, rows: [] };
    };

    await withServer(query, { getUserId: () => null }, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/calendar`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        taxSeasons: Array<{ taxYear: number; milestones: Array<{ id: string; sourceUrl: string; dateDisplay: string }> }>;
        partnerEvents: Record<string, unknown>[];
        locatorUrl: string;
      };
      assert.equal(body.taxSeasons.length, 1);
      assert.equal(body.taxSeasons[0].milestones.length, 2);
      assert.equal(body.taxSeasons[0].milestones[0].id, "ty2026-w2-1099-nec-due");
      assert.equal(body.taxSeasons[0].milestones[1].dateDisplay, "After Feb 15, 2027");
      assert.match(body.taxSeasons[0].milestones[0].sourceUrl, /^https:\/\/www\.irs\.gov\//);
      assert.equal(body.partnerEvents.length, 1);
      assert.equal(body.partnerEvents[0].status, "approved");
      assert.equal("submitter_user_id" in body.partnerEvents[0], false);
      assert.equal("submitterUserId" in body.partnerEvents[0], false);
      assert.equal(body.locatorUrl, "https://freetaxassistance.for.irs.gov/s/sitelocator");
    });
  });

  it("POST /api/partner-events rejects unauthenticated and non-member requests", async () => {
    const query: MockPoolQuery = async () => ({ rowCount: 0, rows: [] });

    await withServer(query, { getUserId: () => null }, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/partner-events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 401);
    });

    await withServer(
      query,
      {
        getUserId: () => "user_nonmember",
        getVerifiedEmails: async () => ["guest@example.org"],
        hasGroupsIoConfig: () => true,
        lookupGroupsIoRole: async () => null,
        lookupModeratorRole: async () => null,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/partner-events`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        assert.equal(res.status, 403);
      },
    );
  });

  it("POST /api/partner-events blocks PII and inserts pending event with server-derived domain", async () => {
    let insertedParams: unknown[] | undefined;
    const query: MockPoolQuery = async (sql, params) => {
      if (sql.includes("INSERT INTO partner_events")) {
        insertedParams = params;
        return {
          rowCount: 1,
          rows: [
            {
              id: "22222222-2222-4222-8222-222222222222",
              title: params?.[0],
              organization_name: params?.[1],
              organization_domain: params?.[2],
              description: params?.[3],
              starts_at: params?.[4],
              ends_at: params?.[5],
              time_zone: params?.[6],
              event_format: params?.[7],
              location: params?.[8],
              event_url: params?.[9],
              status: "pending",
              review_reason: "",
              created_at: "2027-01-10T12:00:00.000Z",
              reviewed_at: null,
            },
          ],
        };
      }
      return { rowCount: 0, rows: [] };
    };

    await withServer(
      query,
      {
        getUserId: () => "user_member_1",
        getVerifiedEmails: async () => ["analyst@brookings.edu"],
        hasGroupsIoConfig: () => true,
        lookupGroupsIoRole: async () => "member",
        lookupModeratorRole: async () => null,
      },
      async (baseUrl) => {
        const piiRes = await fetch(`${baseUrl}/api/partner-events`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Partner Tax Briefing",
            organizationName: "Brookings Institution",
            description: "Contact person@brookings.edu for slides on 2026 credit changes.",
            startsAt: "2027-03-01T15:00:00.000Z",
            endsAt: "2027-03-01T16:00:00.000Z",
            timeZone: "America/New_York",
            format: "online",
            location: "",
            eventUrl: "https://www.brookings.edu/events/tax-briefing",
          }),
        });
        assert.equal(piiRes.status, 400);
        const piiBody = (await piiRes.json()) as { code: string };
        assert.equal(piiBody.code, "PII_BLOCKED");

        const okRes = await fetch(`${baseUrl}/api/partner-events`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Partner Tax Policy Briefing",
            organizationName: "Brookings Institution",
            description: "Research briefing covering refundable tax credit trends for VITA partners.",
            startsAt: "2027-03-01T15:00:00.000Z",
            endsAt: "2027-03-01T16:00:00.000Z",
            timeZone: "America/New_York",
            format: "online",
            location: "",
            eventUrl: "https://www.brookings.edu/events/tax-briefing",
          }),
        });
        assert.equal(okRes.status, 201);
        const created = (await okRes.json()) as { status: string; organizationDomain: string };
        assert.equal(created.status, "pending");
        assert.equal(created.organizationDomain, "brookings.edu");
        assert.equal(insertedParams?.[2], "brookings.edu");
        assert.equal(insertedParams?.[10], "user_member_1");
      },
    );
  });

  it("GET /api/partner-events/mine rejects anonymous/non-member requests and isolates submissions per user", async () => {
    const storedEvents = [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        title: "Alice Partner Workshop",
        organization_name: "Alice Org",
        organization_domain: "alice.org",
        description: "Workshop for Alice's volunteers.",
        starts_at: "2027-03-01T15:00:00.000Z",
        ends_at: "2027-03-01T16:00:00.000Z",
        time_zone: "America/New_York",
        event_format: "online",
        location: "",
        event_url: "https://alice.org/workshop",
        status: "pending",
        review_reason: "",
        created_at: "2027-01-10T12:00:00.000Z",
        reviewed_at: null,
        submitter_user_id: "user_alice",
        intended_roles: [],
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        title: "Bob Partner Briefing",
        organization_name: "Bob Org",
        organization_domain: "bob.org",
        description: "Briefing for Bob's volunteers.",
        starts_at: "2027-03-02T15:00:00.000Z",
        ends_at: "2027-03-02T16:00:00.000Z",
        time_zone: "America/New_York",
        event_format: "online",
        location: "",
        event_url: "https://bob.org/briefing",
        status: "rejected",
        review_reason: "Needs clearer description.",
        created_at: "2027-01-11T12:00:00.000Z",
        reviewed_at: "2027-01-12T12:00:00.000Z",
        submitter_user_id: "user_bob",
        intended_roles: [],
      },
    ];

    const query: MockPoolQuery = async (sql, params) => {
      if (sql.includes("FROM partner_events") && sql.includes("WHERE event.submitter_user_id = $1")) {
        const userId = params?.[0];
        const rows = storedEvents.filter((row) => row.submitter_user_id === userId);
        return { rowCount: rows.length, rows };
      }
      return { rowCount: 0, rows: [] };
    };

    // Anonymous request is rejected with 401
    await withServer(query, { getUserId: () => null }, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/partner-events/mine`);
      assert.equal(res.status, 401);
    });

    // Signed-in non-member is rejected with 403
    await withServer(
      query,
      {
        getUserId: () => "user_nonmember",
        getVerifiedEmails: async () => ["guest@example.org"],
        hasGroupsIoConfig: () => true,
        lookupGroupsIoRole: async () => null,
        lookupModeratorRole: async () => null,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/partner-events/mine`);
        assert.equal(res.status, 403);
      },
    );

    // User Alice sees only Alice's submissions, never Bob's
    await withServer(
      query,
      {
        getUserId: () => "user_alice",
        getVerifiedEmails: async () => ["alice@alice.org"],
        hasGroupsIoConfig: () => true,
        lookupGroupsIoRole: async () => "member",
        lookupModeratorRole: async () => null,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/partner-events/mine`);
        assert.equal(res.status, 200);
        const items = (await res.json()) as Array<{ id: string; title: string }>;
        assert.equal(items.length, 1);
        assert.equal(items[0].id, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
        assert.equal(items[0].title, "Alice Partner Workshop");
      },
    );

    // User Bob sees only Bob's submissions, never Alice's
    await withServer(
      query,
      {
        getUserId: () => "user_bob",
        getVerifiedEmails: async () => ["bob@bob.org"],
        hasGroupsIoConfig: () => true,
        lookupGroupsIoRole: async () => "member",
        lookupModeratorRole: async () => null,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/partner-events/mine`);
        assert.equal(res.status, 200);
        const items = (await res.json()) as Array<{ id: string; title: string }>;
        assert.equal(items.length, 1);
        assert.equal(items[0].id, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
        assert.equal(items[0].title, "Bob Partner Briefing");
      },
    );
  });

  it("validates, stores, and publishes partner-supplied intended volunteer roles", async () => {
    let roleInsertParams: unknown[] | undefined;
    const query: MockPoolQuery = async (sql, params) => {
      if (sql.includes("to_regclass('public.partner_event_roles')")) {
        return {
          rowCount: 1,
          rows: [{ partner_event_roles_table: "partner_event_roles" }],
        };
      }
      if (sql.includes("FROM training_roles") && sql.includes("ANY($1::text[])")) {
        return { rowCount: 1, rows: [{ id: "preparer" }] };
      }
      if (sql.includes("WITH inserted AS")) {
        roleInsertParams = params;
        assert.match(sql, /INSERT INTO partner_event_roles/);
        return {
          rowCount: 1,
          rows: [
            {
              id: "44444444-4444-4444-8444-444444444444",
              title: params?.[0],
              organization_name: params?.[1],
              organization_domain: params?.[2],
              description: params?.[3],
              starts_at: params?.[4],
              ends_at: params?.[5],
              time_zone: params?.[6],
              event_format: params?.[7],
              location: params?.[8],
              event_url: params?.[9],
              status: "pending",
              review_reason: "",
              created_at: "2027-01-10T12:00:00.000Z",
              reviewed_at: null,
              intended_roles: ["Tax return preparer"],
            },
          ],
        };
      }
      if (sql.includes("FROM tax_seasons")) {
        return { rowCount: 0, rows: [] };
      }
      if (sql.includes("FROM partner_events AS event")) {
        return {
          rowCount: 1,
          rows: [
            {
              id: "44444444-4444-4444-8444-444444444444",
              title: "Partner Tax Skills Workshop",
              organization_name: "Brookings Institution",
              organization_domain: "brookings.edu",
              description: "A partner learning session for volunteer return preparers.",
              starts_at: "2027-03-01T15:00:00.000Z",
              ends_at: "2027-03-01T16:00:00.000Z",
              time_zone: "America/New_York",
              event_format: "online",
              location: "",
              event_url: "https://www.brookings.edu/events/tax-briefing",
              status: "approved",
              created_at: "2027-01-10T12:00:00.000Z",
              reviewed_at: "2027-01-11T12:00:00.000Z",
              intended_roles: ["Tax return preparer"],
            },
          ],
        };
      }
      if (sql.includes("FROM site_links")) {
        return { rowCount: 1, rows: [{ url: "https://irs.gov/" }] };
      }
      return { rowCount: 0, rows: [] };
    };

    await withServer(
      query,
      {
        getUserId: () => "user_member_2",
        getVerifiedEmails: async () => ["analyst@brookings.edu"],
        hasGroupsIoConfig: () => true,
        lookupGroupsIoRole: async () => "member",
        lookupModeratorRole: async () => null,
      },
      async (baseUrl) => {
        const submission = await fetch(`${baseUrl}/api/partner-events`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Partner Tax Skills Workshop",
            organizationName: "Brookings Institution",
            description: "A partner learning session for volunteer return preparers.",
            startsAt: "2027-03-01T15:00:00.000Z",
            endsAt: "2027-03-01T16:00:00.000Z",
            timeZone: "America/New_York",
            format: "online",
            location: "",
            eventUrl: "https://www.brookings.edu/events/tax-briefing",
            intendedRoleIds: ["preparer"],
          }),
        });
        assert.equal(submission.status, 201);
        const created = (await submission.json()) as { intendedRoles: string[] };
        assert.deepEqual(created.intendedRoles, ["Tax return preparer"]);
        assert.deepEqual(roleInsertParams?.[11], ["preparer"]);

        const invalid = await fetch(`${baseUrl}/api/partner-events`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Partner Tax Skills Workshop",
            organizationName: "Brookings Institution",
            description: "A partner learning session for volunteer return preparers.",
            startsAt: "2027-03-01T15:00:00.000Z",
            endsAt: "2027-03-01T16:00:00.000Z",
            timeZone: "America/New_York",
            format: "online",
            location: "",
            eventUrl: "https://www.brookings.edu/events/tax-briefing",
            intendedRoleIds: ["unknown-role"],
          }),
        });
        assert.equal(invalid.status, 400);

        const calendar = await fetch(`${baseUrl}/api/calendar`);
        assert.equal(calendar.status, 200);
        const calendarBody = (await calendar.json()) as {
          partnerEvents: { intendedRoles: string[] }[];
        };
        assert.deepEqual(calendarBody.partnerEvents[0]?.intendedRoles, ["Tax return preparer"]);
      },
    );
  });

  it("Admin review rejects non-moderators, requires rejection reason, and approves pending events", async () => {
    const eventId = "33333333-3333-4333-8333-333333333333";
    const query: MockPoolQuery = async (sql, params) => {
      if (sql.includes("UPDATE partner_events")) {
        return {
          rowCount: 1,
          rows: [
            {
              id: eventId,
              title: "National VITA Learning Session",
              organization_name: "Code for America",
              organization_domain: "codeforamerica.org",
              description: "Partner training session covering IRS software updates.",
              starts_at: "2027-03-10T15:00:00.000Z",
              ends_at: "2027-03-10T16:00:00.000Z",
              time_zone: "America/New_York",
              event_format: "online",
              location: "",
              event_url: "https://codeforamerica.org/events/vita-session",
              status: params?.[1],
              review_reason: params?.[3],
              created_at: "2027-01-12T12:00:00.000Z",
              reviewed_at: "2027-01-13T12:00:00.000Z",
            },
          ],
        };
      }
      return { rowCount: 0, rows: [] };
    };

    await withServer(
      query,
      {
        getUserId: () => "user_member_only",
        getVerifiedEmails: async () => ["member@codeforamerica.org"],
        hasGroupsIoConfig: () => true,
        lookupGroupsIoRole: async () => "member",
        lookupModeratorRole: async () => null,
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/admin/partner-events/${eventId}/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision: "approve", reason: "" }),
        });
        assert.equal(res.status, 403);
      },
    );

    await withServer(
      query,
      {
        getUserId: () => "user_mod_1",
        getVerifiedEmails: async () => ["mod@codeforamerica.org"],
        hasGroupsIoConfig: () => true,
        lookupGroupsIoRole: async () => "moderator",
        lookupModeratorRole: async () => null,
      },
      async (baseUrl) => {
        const missingReason = await fetch(`${baseUrl}/api/admin/partner-events/${eventId}/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision: "reject", reason: "" }),
        });
        assert.equal(missingReason.status, 400);

        const approved = await fetch(`${baseUrl}/api/admin/partner-events/${eventId}/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision: "approve", reason: "" }),
        });
        assert.equal(approved.status, 200);
        const body = (await approved.json()) as { status: string };
        assert.equal(body.status, "approved");
      },
    );
  });

  it("IRS calendar milestone routes require moderators and validate official HTTPS sources", async () => {
    let insertedId = "";
    let currentActive = true;
    const query: MockPoolQuery = async (sql, params) => {
      if (sql.includes("SELECT tax_year FROM tax_seasons")) {
        return { rowCount: 1, rows: [{ tax_year: params?.[0] ?? 2026 }] };
      }
      if (sql.includes("INSERT INTO irs_calendar_milestones")) {
        insertedId = String(params?.[0]);
        return {
          rowCount: 1,
          rows: [
            {
              id: insertedId,
              tax_year: params?.[1],
              title: params?.[2],
              milestone_date: params?.[3],
              date_display: params?.[4],
              category: params?.[5],
              description: params?.[6],
              source_label: params?.[7],
              source_url: params?.[8],
              verified_on: params?.[9],
              sort_order: params?.[10],
              is_active: params?.[11],
            },
          ],
        };
      }
      if (sql.includes("SET is_active = false")) {
        currentActive = false;
        return {
          rowCount: 1,
          rows: [
            {
              id: insertedId,
              tax_year: 2026,
              title: "Filing season opens",
              milestone_date: "2027-01-25",
              date_display: "",
              category: "filing_window",
              description: "The IRS begins accepting returns.",
              source_label: "IRS newsroom",
              source_url: "https://www.irs.gov/newsroom",
              verified_on: "2026-12-16",
              sort_order: 10,
              is_active: currentActive,
            },
          ],
        };
      }
      if (sql.includes("UPDATE irs_calendar_milestones")) {
        currentActive = Boolean(params?.[11]);
        return {
          rowCount: 1,
          rows: [
            {
              id: params?.[0],
              tax_year: params?.[1],
              title: params?.[2],
              milestone_date: params?.[3],
              date_display: params?.[4],
              category: params?.[5],
              description: params?.[6],
              source_label: params?.[7],
              source_url: params?.[8],
              verified_on: params?.[9],
              sort_order: params?.[10],
              is_active: currentActive,
            },
          ],
        };
      }
      return { rowCount: 0, rows: [] };
    };
    const moderatorDeps: PartnerAuthDeps = {
      getUserId: () => "user_mod_1",
      getVerifiedEmails: async () => ["mod@example.org"],
      hasGroupsIoConfig: () => true,
      lookupGroupsIoRole: async () => "moderator",
      lookupModeratorRole: async () => null,
    };
    const milestone = {
      taxYear: 2026,
      title: "Filing season opens",
      milestoneDate: "2027-01-25",
      dateDisplay: "",
      category: "filing_window",
      description: "The IRS begins accepting returns.",
      sourceLabel: "IRS newsroom",
      sourceUrl: "https://www.irs.gov/newsroom",
      verifiedOn: "2026-12-16",
      sortOrder: 10,
      isActive: true,
    };

    await withServer(query, moderatorDeps, async (baseUrl) => {
      const listed = await fetch(`${baseUrl}/api/admin/irs-calendar-milestones`);
      assert.equal(listed.status, 200);
      assert.deepEqual(await listed.json(), { taxYears: [2026], milestones: [] });

      const insecureSource = await fetch(`${baseUrl}/api/admin/irs-calendar-milestones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...milestone, sourceUrl: "http://www.irs.gov/newsroom" }),
      });
      assert.equal(insecureSource.status, 400);
      assert.equal(
        ((await insecureSource.json()) as { code: string }).code,
        "INVALID_CALENDAR_MILESTONE",
      );

      const nonIrsSource = await fetch(`${baseUrl}/api/admin/irs-calendar-milestones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...milestone, sourceUrl: "https://example.org/irs" }),
      });
      assert.equal(nonIrsSource.status, 400);

      const created = await fetch(`${baseUrl}/api/admin/irs-calendar-milestones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(milestone),
      });
      assert.equal(created.status, 201);
      const createdBody = (await created.json()) as { id: string; sourceUrl: string };
      assert.ok(createdBody.id);
      assert.equal(createdBody.sourceUrl, milestone.sourceUrl);
      insertedId = createdBody.id;

      const edited = await fetch(
        `${baseUrl}/api/admin/irs-calendar-milestones/${encodeURIComponent(insertedId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...milestone, title: "Updated filing season opening" }),
        },
      );
      assert.equal(edited.status, 200);
      assert.equal(
        ((await edited.json()) as { title: string }).title,
        "Updated filing season opening",
      );

      const deactivated = await fetch(
        `${baseUrl}/api/admin/irs-calendar-milestones/${encodeURIComponent(insertedId)}/deactivate`,
        { method: "POST" },
      );
      assert.equal(deactivated.status, 200);
      assert.equal(((await deactivated.json()) as { isActive: boolean }).isActive, false);
    });

    await withServer(
      query,
      {
        ...moderatorDeps,
        lookupGroupsIoRole: async () => "member",
      },
      async (baseUrl) => {
        const forbidden = await fetch(`${baseUrl}/api/admin/irs-calendar-milestones`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(milestone),
        });
        assert.equal(forbidden.status, 403);
        assert.equal(
          ((await forbidden.json()) as { code: string }).code,
          "MODERATOR_REQUIRED",
        );
      },
    );

    await withServer(query, { getUserId: () => null }, async (baseUrl) => {
      const unauthorized = await fetch(`${baseUrl}/api/admin/irs-calendar-milestones`);
      assert.equal(unauthorized.status, 401);
      assert.equal(
        ((await unauthorized.json()) as { code: string }).code,
        "UNAUTHORIZED",
      );
    });
  });
});
