/**
 * Every database update, in the order it runs. Add new files to the end.
 *
 * `alreadyApplied` is for the files that were run by hand before this list
 * existed. It is a query returning true when the database has the file's effect.
 * On an existing database such a file is recorded without running, so it cannot
 * overwrite later edits. New files must not have it.
 *
 * `runIfAbsent` is for files that may or may not have been run by hand: record
 * the file when `alreadyApplied` is true, and run it when it is not.
 */
export interface DbUpdate {
  /** Path under lib/db. */
  file: string;
  alreadyApplied?: string;
  runIfAbsent?: boolean;
}

const literals = (values: string[]) =>
  values.map((value) => `'${value.replaceAll("'", "''")}'`).join(", ");

const allOf = (...checks: string[]) =>
  `SELECT ${checks.map((check) => `(${check})`).join(" AND ")}`;

const hasTables = (...tables: string[]) =>
  allOf(...tables.map((table) => `SELECT to_regclass(${literals([`public.${table}`])}) IS NOT NULL`));

const hasColumn = (table: string, column: string) =>
  `SELECT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${literals([table])} AND column_name = ${literals([column])})`;

const KEY_OF: Record<string, string> = {
  guides: "slug",
  tax_seasons: "tax_year::text",
  tax_parameters: "parameter_key || '|' || jurisdiction || '|' || tax_year",
  site_settings: "setting_key",
  efile_reject_codes: "code",
};

/** True when every listed row exists. Values are not compared, so edits pass. */
const hasRows = (rows: Record<string, string[]>) =>
  allOf(
    ...Object.entries(rows).map(([table, keys]) => {
      if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error(`Invalid table name: ${table}`); const key = KEY_OF[table] ?? "id";
      return `SELECT count(DISTINCT ${key}) = ${keys.length} FROM ${table} WHERE ${key} IN (${literals(keys)})`;
    }),
  );

const lacksSettings = (...keys: string[]) =>
  `SELECT NOT EXISTS (SELECT 1 FROM site_settings WHERE setting_key IN (${literals(keys)}))`;

export const DB_UPDATES: DbUpdate[] = [
  { file: "migrations/0001-schema-migrations.sql", alreadyApplied: hasTables("schema_migrations") },
  { file: "migrations/0002-relational-reference-schema.sql", alreadyApplied: hasTables("tax_seasons", "topic_areas", "starter_sets", "tax_parameters", "publications", "guides", "pub_corrections", "site_links", "site_prompts", "site_settings", "sync_state", "topic_signals", "guide_suggestions", "moderators") },
  { file: "migrations/0003-rag-chunks-pgvector.sql", alreadyApplied: hasTables("rag_chunks", "rag_embedding_checkpoints") },
  { file: "migrations/0004-partner-events.sql", alreadyApplied: hasTables("partner_events") },
  { file: "migrations/0005-training-links-kind.sql", alreadyApplied: `SELECT EXISTS (SELECT 1 FROM pg_constraint
    WHERE conname = 'site_links_kind_check' AND pg_get_constraintdef(oid) LIKE '%training%')` },
  { file: "migrations/0006-training-learning-content.sql", alreadyApplied: hasTables("training_steps", "training_step_resources", "training_tracks") },
  { file: "migrations/0007-role-based-training-and-event-roles.sql", alreadyApplied: allOf(
    hasTables("training_roles", "training_role_steps", "training_role_resources", "partner_event_roles"),
    hasColumn("training_steps", "stage"),
    hasColumn("site_links", "source_type"),
  ) },
  { file: "migrations/0008-topic-sections-and-training-metadata.sql", alreadyApplied: allOf(
    hasTables("training_source_types", "training_stages"),
    hasColumn("topic_areas", "section"),
    hasColumn("site_links", "is_core_training_reference"),
  ) },
  { file: "seeds/0002-seed-verified-reference-data.sql", alreadyApplied: hasRows({
    guides: [
      "educator-expenses-early-childhood-educators",
      "form-13614-c-intake-common-gaps",
      "ip-pin-and-id-me-sign-in",
      "missing-w-2-or-1099-g",
      "qualifying-relative-gross-income-test",
      "when-a-return-is-out-of-scope",
    ],
    pub_corrections: [
      "correction-pub-4012-p-b-25",
      "correction-pub-4012-p-c-3",
    ],
    publications: [
      "pub-4012-2026",
      "pub-4491-2026",
      "pub-529-2026",
      "pub-5378-2026",
      "pub-5683-2026",
      "vta-2027-01",
    ],
    site_links: [
      "irs-vita-tce-grants",
      "irs-volunteer-alerts",
      "pub-5683-vita-tce-scope",
      "taxslayer-practice-lab",
      "taxslayer-support",
      "vitaquality-resources",
      "vitaresources-community",
    ],
    site_prompts: [
      "assistant-educator",
      "assistant-prior-year",
      "assistant-qr",
      "task-cert-exam",
      "task-current-numbers",
      "task-efile-reject",
      "task-forms",
      "task-irs-letters",
      "task-itin",
      "task-pub-errata",
      "task-scope",
    ],
    site_settings: [
      "footer_disclaimer",
      "peer_bar_text",
      "site_tagline",
      "site_title",
    ],
    starter_sets: [
      "Cert exam and guide updates",
      "New coordinator starter",
      "State tax law",
      "Virtual prep and portals",
    ],
    tax_parameters: [
      "early_childhood_facility_child_cutoff|US-FED|2026",
      "educator_expense_schedule_1_cap|US-FED|2026",
      "educator_minimum_hours|US-FED|2026",
      "qualifying_relative_gross_income_limit|US-FED|2025",
      "qualifying_relative_gross_income_limit|US-FED|2026",
    ],
    tax_seasons: [
      "2025",
      "2026",
    ],
    topic_areas: [
      "grants-compliance-and-spec",
      "itin-caa-and-immigrant-support",
      "notices-transcripts-and-litc",
      "site-ops-events-and-admin",
      "software-and-efile",
      "tax-law-and-forms",
      "training-cert-and-errata",
      "virtual-diy-and-scope",
    ],
  }) },
  { file: "seeds/0003-seed-irs-vita-locator.sql", alreadyApplied: hasRows({
    site_links: [
      "irs-vita-tce-site-locator",
    ],
  }) },
  { file: "seeds/0004-seed-irs-training-resources.sql", alreadyApplied: hasRows({
    site_links: [
      "irs-link-and-learn-taxes",
      "irs-link-learn-course-index",
      "irs-partner-volunteer-center",
      "irs-pub-4491-training-guide",
      "irs-pub-4961-ethics",
      "irs-pub-5101-intake-qr",
      "irs-pub-5192-accessibility",
      "irs-vita-tce-central",
      "irs-volunteer-training-resources",
    ],
  }) },
  { file: "seeds/0005-seed-training-learning-content.sql", alreadyApplied: hasRows({
    training_steps: [
      "certification",
      "ethics-intake",
      "practice-lab",
      "tax-law",
    ],
    training_tracks: [
      "advanced",
      "basic",
      "site-leadership",
      "specialty",
    ],
  }) },
  { file: "seeds/0006-seed-training-role-paths.sql", alreadyApplied: hasRows({
    site_links: [
      "cashmd-training-materials",
      "irs-pub-4012-volunteer-resource-guide",
      "irs-pub-5166-certification",
      "irs-pub-5451-orientation",
      "irs-volunteer-role-page",
      "taxslayer-vita-support",
    ],
    training_roles: [
      "greeter-screener-client-facilitator",
      "instructor",
      "interpreter-translator",
      "marketing-volunteer",
      "preparer",
      "quality-reviewer",
      "site-coordinator",
      "tax-coach-self-preparation",
      "technology-coordinator",
      "volunteer-coordinator-recruiter",
    ],
    training_steps: [
      "accessible-communication",
      "annual-vsc",
      "community-outreach",
      "confirm-required-certification",
      "confirm-role-scope",
      "document-review",
      "explain-next-steps",
      "intake-interview",
      "quality-review-handoff",
      "role-understanding-self-check",
      "self-preparation-support",
      "site-operations",
      "software-diagnostics",
      "teach-with-official-materials",
      "technology-support",
      "volunteer-recruitment",
    ],
  }) },
  { file: "migrations/0009-irs-calendar-milestones-and-reference-data.sql", alreadyApplied: hasTables("irs_calendar_milestones") },
  { file: "seeds/0007-seed-irs-calendar-milestones-and-2026-reference-data.sql", alreadyApplied: hasRows({
    guides: [
      "interpreter-and-language-support-at-vita-sites",
      "marketing-and-outreach-for-vita-tce-sites",
    ],
    irs_calendar_milestones: [
      "ty2025-extended-filing-deadline",
      "ty2025-federal-filing-deadline",
      "ty2025-path-act-refund-hold",
      "ty2025-season-opened",
      "ty2025-w2-1099-nec-due",
      "ty2026-annual-reference-review",
      "ty2026-extended-filing-deadline",
      "ty2026-federal-filing-deadline",
      "ty2026-path-act-refund-hold",
      "ty2026-vita-hotline-opens",
      "ty2026-w2-1099-nec-due",
    ],
    tax_parameters: [
      "additional_child_tax_credit_refundable_max|US-FED|2026",
      "additional_standard_deduction_married|US-FED|2026",
      "additional_standard_deduction_unmarried|US-FED|2026",
      "child_tax_credit_max|US-FED|2026",
      "credit_for_other_dependents_max|US-FED|2026",
      "eitc_investment_income_limit|US-FED|2026",
      "eitc_max_0_children|US-FED|2026",
      "eitc_max_1_child|US-FED|2026",
      "eitc_max_2_children|US-FED|2026",
      "eitc_max_3_plus_children|US-FED|2026",
      "standard_deduction_dependent_minimum|US-FED|2026",
      "standard_deduction_hoh|US-FED|2026",
      "standard_deduction_mfj_qss|US-FED|2026",
      "standard_deduction_single_mfs|US-FED|2026",
    ],
  }) },
  { file: "seeds/0008-seed-individual-filing-publications.sql", alreadyApplied: hasRows({
    publications: [
      "inst-1040-2025",
      "pub-17-2025",
    ],
  }) },
  { file: "seeds/0009-seed-2025-tax-parameters.sql", alreadyApplied: hasRows({
    tax_parameters: [
      "additional_child_tax_credit_refundable_max|US-FED|2025",
      "additional_standard_deduction_married|US-FED|2025",
      "additional_standard_deduction_unmarried|US-FED|2025",
      "child_tax_credit_max|US-FED|2025",
      "credit_for_other_dependents_max|US-FED|2025",
      "educator_expense_schedule_1_cap|US-FED|2025",
      "educator_minimum_hours|US-FED|2025",
      "eitc_investment_income_limit|US-FED|2025",
      "eitc_max_0_children|US-FED|2025",
      "eitc_max_1_child|US-FED|2025",
      "eitc_max_2_children|US-FED|2025",
      "eitc_max_3_plus_children|US-FED|2025",
      "standard_deduction_dependent_minimum|US-FED|2025",
      "standard_deduction_hoh|US-FED|2025",
      "standard_deduction_mfj_qss|US-FED|2025",
      "standard_deduction_single_mfs|US-FED|2025",
    ],
  }) },
  { file: "migrations/0010-remove-duplicate-site-setting-keys.sql", alreadyApplied: lacksSettings("site_name", "community_discussion_url", "peer_bar_notice", "footer_notice") },
  { file: "migrations/0011-remove-unused-site-settings.sql", alreadyApplied: lacksSettings("content_as_of", "dear_brad_mode", "search_tab_label") },
  { file: "migrations/0012-reject-codes.sql", alreadyApplied: hasTables("efile_reject_codes") },
  { file: "seeds/0010-seed-common-reject-codes.sql", alreadyApplied: hasRows({
    efile_reject_codes: [
      "F8962-070",
      "IND-031-04",
      "IND-181-01",
      "IND-516-01",
      "R0000-500-01",
      "SH-F1040-520-01",
    ],
  }) },
  { file: "seeds/0011-seed-official-irs-site-coordinator-links.sql", alreadyApplied: hasRows({
    site_links: [
      "irs-form-13614c",
      "irs-pub-5088-coordinator-training",
      "irs-pub-5325-training-cert",
      "irs-site-coordinator-corner",
    ],
  }) },
  { file: "seeds/0012-seed-high-demand-guides.sql", alreadyApplied: hasRows({
    guides: [
      "handling-efile-rejects-and-form-8962-mismatches",
      "irs-letters-identity-theft-and-litc-tas-referrals",
      "itin-form-w7-and-prwora-refundable-credit-rules",
      "quality-site-requirements-and-form-6729c-reviews",
      "virtual-drop-off-returns-and-form-14446",
      "vita-tce-certification-and-form-13615",
    ],
  }) },
  { file: "seeds/0013-seed-ty2026-guides-and-ecosystem-tools.sql", alreadyApplied: hasRows({
    guides: [
      "foreign-student-and-nonresident-form-1040nr",
      "marketplace-form-1095a-and-form-8962",
      "working-families-tax-cuts-schedule-1a",
    ],
    site_links: [
      "tool-nhtsa-vin-decoder",
    ],
  }) },
  { file: "seeds/0014-seed-dec2026-errata-w4-and-prwora-sync.sql", alreadyApplied: hasRows({
    guides: [
      "form-w4-2027-withholding-and-credits-worksheet",
    ],
    pub_corrections: [
      "correction-2026-advanced-test-q35",
      "correction-2026-basic-test-q10",
      "correction-2026-foreign-student-pre-obbba",
      "correction-2026-military-cert-training",
      "correction-2026-opi-test-q4",
      "correction-2026-pub-4189-update",
    ],
    publications: [
      "form-w4-2027",
    ],
  }) },
  { file: "seeds/0015-seed-errata-13615-and-530a-pubs.sql", alreadyApplied: hasRows({
    pub_corrections: [
      "correction-2026-form-13615-print",
    ],
    publications: [
      "form-4547-2026",
      "pub-4299-evergreen",
    ],
  }) },
  { file: "seeds/0016-trim-home-tasks-and-community-link.sql" },
  // Merged before this list existed, so either may already have been run by hand.
  { file: "migrations/0013-handouts.sql", alreadyApplied: hasTables("handouts"), runIfAbsent: true },
  {
    file: "seeds/0017-seed-handouts.sql",
    alreadyApplied: "SELECT EXISTS (SELECT 1 FROM handouts)",
    runIfAbsent: true,
  },
  { file: "seeds/0018-correct-reject-codes.sql" },
  { file: "seeds/0019-remove-certification-test-answers.sql" },
  { file: "seeds/0020-correct-source-links.sql" },
  { file: "seeds/0021-add-program-income-guidelines.sql" },
  { file: "migrations/0014-immigration-statuses.sql" },
  { file: "seeds/0022-seed-immigration-statuses.sql" },
  { file: "migrations/0015-irs-letters.sql" },
  { file: "seeds/0023-seed-irs-letters-and-site-sheets.sql" },
  { file: "migrations/0016-search-synonyms.sql" },
  { file: "seeds/0024-seed-search-synonyms.sql" },
  { file: "migrations/0017-tax-number-topics.sql" },
  { file: "seeds/0025-add-tax-numbers.sql" },
  { file: "seeds/0026-use-plain-headings.sql" },
  { file: "migrations/0018-site-pages.sql" },
  { file: "seeds/0027-seed-privacy-and-accessibility.sql" },
  { file: "seeds/0028-add-puerto-rico-certification.sql" },
  { file: "seeds/0029-add-credit-health-and-scope-numbers.sql" },
  { file: "seeds/0030-correct-tips-and-marketplace-guides.sql" },
  { file: "seeds/0031-add-reject-codes-cp59-and-search-words.sql" },
  { file: "seeds/0032-add-2025-values-and-dependent-care-correction.sql" },
  { file: "seeds/0033-separate-credit-rule-form-and-lawsuits.sql" },
  { file: "seeds/0034-add-income-form-guides.sql" },
  { file: "seeds/0035-add-fix-a-filed-return-guide.sql" },
  { file: "seeds/0036-add-family-change-guides.sql" },
  { file: "seeds/0037-add-site-security-and-emergency-plans.sql" },
  { file: "seeds/0038-add-credits-that-ended-or-start-guide.sql" },
  { file: "seeds/0039-add-form-1040-citizenship-and-work-question.sql" },
  { file: "seeds/0040-add-reject-codes-and-eitc-awareness-day.sql" },
  { file: "seeds/0041-add-household-table-and-shorten-emergency-sheet.sql" },
  { file: "seeds/0042-put-eitc-awareness-day-in-date-order.sql" },
  { file: "migrations/0019-tipped-occupations.sql" },
  { file: "seeds/0043-seed-tipped-occupations.sql" },
  { file: "seeds/0044-seed-2027-w4-parameters.sql" },
  { file: "seeds/0045-add-federal-scholarship-tax-credit-topic.sql" },
  { file: "seeds/0046-seed-drive-prwora-litc-and-greeter-handouts.sql" },
  { file: "seeds/0047-seed-tools-params-and-bilingual-handouts.sql" },
  { file: "seeds/0048-fix-audit-copy-params-privacy-and-guides.sql" },
  { file: "migrations/0020-rag-chunks-embedding-v2-1536.sql" },
  { file: "seeds/0049-rename-to-navigator.sql" },
  { file: "seeds/0050-add-plain-question-search-words.sql" },
  { file: "migrations/0021-source-checks.sql" },
  { file: "seeds/0051-cite-the-2025-law-for-amended-statutes.sql" },
  { file: "seeds/0052-hold-three-unsupported-corrections.sql" },
  { file: "seeds/0053-update-the-site-for-january-1-2027.sql" },
  { file: "seeds/0054-say-which-credits-an-itin-allows.sql" },
  { file: "seeds/0055-add-late-filing-minimum-and-fica-refund.sql" },
];
