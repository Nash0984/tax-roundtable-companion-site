import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildAndroidAssetLinks,
  buildSecurityTxt,
  isAllowedCorsOrigin,
  metadataFromGuideRow,
  metadataFromHandoutRow,
  updateGuideMetadata,
  updatePageCanonical,
  updatePageSiteTitle,
} from "./app";
import {
  invalidateSiteTitleCache,
  readCachedSiteTitle,
  writeCachedSiteTitle,
} from "./lib/site-title-cache";

describe("initial guide HTML metadata", () => {
  const guide = {
    title: "Intake [Guide](https://example.org)",
    summary: "Use `Form 13614-C` with care.",
    site_title: "Roundtable",
  };

  it("uses live guide titles and summaries for article and print pages", () => {
    assert.deepEqual(metadataFromGuideRow(guide, false), {
      title: "Intake Guide | Roundtable",
      description: "Use Form 13614-C with care.",
    });
    assert.deepEqual(metadataFromGuideRow(guide, true), {
      title: "Print: Intake Guide | Roundtable",
      description: "Use Form 13614-C with care.",
    });
  });

  it("uses live handout titles and summaries", () => {
    assert.deepEqual(
      metadataFromHandoutRow({
        title: "You owe tax. Now what?",
        summary: "Options for `balance-due` returns.",
        site_title: "Roundtable",
      }),
      {
        title: "You owe tax. Now what? | Roundtable",
        description: "Options for balance-due returns.",
      },
    );
  });

  it("escapes guide metadata, updates canonical and og:url, and applies the correct crawler directive", () => {
    const html = `<title>old</title>
      <link rel="canonical" href="https://free-tax-prep-navigator.cloud.run/" />
      <meta property="og:url" content="https://free-tax-prep-navigator.cloud.run/" />
      <meta name="description" content="old" />
      <meta name="robots" content="index, follow" />
      <meta property="og:title" content="old" />
      <meta property="og:description" content="old" />
      <meta name="twitter:title" content="old" />
      <meta name="twitter:description" content="old" />`;
    const updated = updateGuideMetadata(
      html,
      `Print: A <Guide> | Roundtable`,
      `Use Form 13614-C & review the <source>.`,
      true,
      "https://free-tax-prep-navigator.cloud.run/guides/intake/print/",
    );

    assert.match(updated, /<title>Print: A &lt;Guide&gt; \| Roundtable<\/title>/);
    assert.match(
      updated,
      /rel="canonical" href="https:\/\/free-tax-prep-navigator\.cloud\.run\/guides\/intake\/print\/"/,
    );
    assert.match(
      updated,
      /property="og:url" content="https:\/\/free-tax-prep-navigator\.cloud\.run\/guides\/intake\/print\/"/,
    );
    assert.match(updated, /name="description" content="Use Form 13614-C &amp; review the &lt;source&gt;."/);
    assert.match(updated, /name="robots" content="noindex, nofollow"/);
    assert.match(updated, /property="og:title" content="Print: A &lt;Guide&gt; \| Roundtable"/);
    assert.match(updated, /name="twitter:description" content="Use Form 13614-C &amp; review the &lt;source&gt;."/);
  });

  it("updates canonical and og:url standalone", () => {
    const html = `<link rel="canonical" href="https://free-tax-prep-navigator.cloud.run/" /><meta property="og:url" content="https://free-tax-prep-navigator.cloud.run/" />`;
    const updated = updatePageCanonical(html, "https://free-tax-prep-navigator.cloud.run/tools/");
    assert.match(
      updated,
      /rel="canonical" href="https:\/\/free-tax-prep-navigator\.cloud\.run\/tools\/"/,
    );
    assert.match(
      updated,
      /property="og:url" content="https:\/\/free-tax-prep-navigator\.cloud\.run\/tools\/"/,
    );
  });

  it("updates static route titles with the current site title without duplicating the home title", () => {
    const html = `<title>IRS dates and partner events | Old Site</title>
      <meta property="og:title" content="IRS dates and partner events | Old Site" />
      <meta name="twitter:title" content="IRS dates and partner events | Old Site" />`;
    const updated = updatePageSiteTitle(html, "New Site");

    assert.match(updated, /<title>IRS dates and partner events \| New Site<\/title>/);
    assert.match(updated, /property="og:title" content="IRS dates and partner events \| New Site"/);

    const home = updatePageSiteTitle(
      `<title>Old Site</title><meta property="og:title" content="Old Site" /><meta name="twitter:title" content="Old Site" />`,
      "New Site",
    );
    assert.match(home, /<title>New Site<\/title>/);
    assert.doesNotMatch(home, /Old Site/);
  });
});

describe("CORS origin allow-list and site title cache", () => {
  it("allows same-origin, Cloud Run production, and localhost in non-production while blocking arbitrary origins", () => {
    assert.equal(isAllowedCorsOrigin(undefined), true);
    assert.equal(isAllowedCorsOrigin("https://free-tax-prep-navigator.cloud.run"), true);
    assert.equal(isAllowedCorsOrigin("https://tax-roundtable.cloud.run"), false);
    assert.equal(isAllowedCorsOrigin("http://localhost:20756"), true);
    assert.equal(isAllowedCorsOrigin("https://evil.example.com"), false);
    assert.equal(isAllowedCorsOrigin("not-a-valid-url"), false);
  });

  it("caches and invalidates site_title entries cleanly", () => {
    invalidateSiteTitleCache();
    assert.equal(readCachedSiteTitle(), null);
    writeCachedSiteTitle("Free Tax Prep Roundtable");
    assert.equal(readCachedSiteTitle(), "Free Tax Prep Roundtable");
    invalidateSiteTitleCache();
    assert.equal(readCachedSiteTitle(), null);
  });
});

describe("Android Digital Asset Links builder", () => {
  const fp1 =
    "aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99:aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99";
  const fp2 =
    "11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF";

  it("returns an empty array when unset or containing only invalid entries", () => {
    assert.deepEqual(buildAndroidAssetLinks(undefined), []);
    assert.deepEqual(buildAndroidAssetLinks("  , not-a-fingerprint , AA:BB "), []);
  });

  it("normalizes valid comma-separated SHA-256 fingerprints and skips malformed entries", () => {
    assert.deepEqual(buildAndroidAssetLinks(` ${fp1} , bad-value , ${fp2} `), [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.taxroundtable.mobile",
          sha256_cert_fingerprints: [fp1.toUpperCase(), fp2.toUpperCase()],
        },
      },
    ]);
  });
});

describe("RFC 9116 security.txt builder", () => {
  it("emits required Contact, Policy, Canonical, Preferred-Languages, and Expires fields using https", () => {
    const body = buildSecurityTxt("2027-12-31T23:59:59Z");
    assert.match(
      body,
      /^Contact: https:\/\/github\.com\/Nash0984\/tax-roundtable-companion-site\/security\/advisories\/new$/m,
    );
    assert.match(
      body,
      /^Policy: https:\/\/github\.com\/Nash0984\/tax-roundtable-companion-site\/blob\/main\/SECURITY\.md$/m,
    );
    assert.match(
      body,
      /^Canonical: https:\/\/free-tax-prep-navigator\.cloud\.run\/\.well-known\/security\.txt$/m,
    );
    assert.match(body, /^Preferred-Languages: en, es$/m);
    assert.match(body, /^Expires: 2027-12-31T23:59:59Z$/m);
    assert.ok(body.endsWith("\n"));
  });
});

