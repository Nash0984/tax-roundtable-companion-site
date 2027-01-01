import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name'),
  role: text('role').notNull().default('member'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const taxSeasons = pgTable('tax_seasons', {
  taxYear: integer('tax_year').primaryKey(),
  filingSeasonYear: integer('filing_season_year').notNull(),
  isActive: boolean('is_active').notNull().default(false),
  seasonOpensOn: text('season_opens_on').notNull(),
  filingDeadlineOn: text('filing_deadline_on').notNull(),
  annualReviewOn: text('annual_review_on').notNull(),
  notes: text('notes').notNull().default(''),
});

export const irsCalendarMilestones = pgTable('irs_calendar_milestones', {
  id: text('id').primaryKey(),
  taxYear: integer('tax_year').notNull(),
  title: text('title').notNull(),
  milestoneDate: text('milestone_date'),
  dateDisplay: text('date_display').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull().default(''),
  sourceLabel: text('source_label').notNull().default(''),
  sourceUrl: text('source_url').notNull().default(''),
  verifiedOn: text('verified_on').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(100),
  isActive: boolean('is_active').notNull().default(true),
});

export const topicAreas = pgTable('topic_areas', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  section: text('section').notNull().default('tax_prep_reference'),
  sortOrder: integer('sort_order').notNull().default(100),
  isActive: boolean('is_active').notNull().default(true),
});

export const starterSets = pgTable('starter_sets', {
  id: text('id').primaryKey(),
  label: text('label').notNull(),
  sortOrder: integer('sort_order').notNull().default(100),
  isActive: boolean('is_active').notNull().default(true),
});

export const sitePrompts = pgTable('site_prompts', {
  id: text('id').primaryKey(),
  placement: text('placement').notNull(),
  label: text('label').notNull(),
  href: text('href').notNull(),
  iconName: text('icon_name').notNull().default('BookOpen'),
  sortOrder: integer('sort_order').notNull().default(100),
  isActive: boolean('is_active').notNull().default(true),
});

export const siteSettings = pgTable('site_settings', {
  settingKey: text('setting_key').primaryKey(),
  valueText: text('value_text').notNull(),
  description: text('description').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const taxParameters = pgTable('tax_parameters', {
  id: text('id').primaryKey(),
  parameterKey: text('parameter_key').notNull(),
  label: text('label').notNull(),
  jurisdiction: text('jurisdiction').notNull().default('US-FED'),
  taxYear: integer('tax_year').notNull(),
  effectiveFrom: text('effective_from').notNull(),
  effectiveTo: text('effective_to'),
  valueType: text('value_type').notNull().default('currency'),
  valueNumeric: doublePrecision('value_numeric'),
  valueText: text('value_text').notNull(),
  unit: text('unit').notNull().default('USD'),
  authorityCitation: text('authority_citation').notNull().default(''),
  authorityUrl: text('authority_url').notNull().default(''),
  status: text('status').notNull().default('active'),
  verifiedOn: text('verified_on').notNull().default(''),
  notes: text('notes').notNull().default(''),
  topic: text('topic').notNull().default('Other numbers'),
  sortOrder: integer('sort_order').notNull().default(100),
});

export const guides = pgTable('guides', {
  slug: text('slug').primaryKey(),
  title: text('title').notNull(),
  topicArea: text('topic_area').notNull(),
  taxYear: integer('tax_year').notNull(),
  status: text('status').notNull().default('published'),
  summary: text('summary').notNull(),
  shortAnswer: text('short_answer').notNull(),
  scope: text('scope').notNull(),
  sourceLine: text('source_line').notNull(),
  atYourSite: text('at_your_site').notNull(),
  optionsHeading: text('options_heading'),
  options: jsonb('options').notNull().default([]),
  sections: jsonb('sections').notNull().default([]),
  sources: jsonb('sources').notNull().default([]),
  referencesList: jsonb('references_list').notNull().default([]),
  starterSets: jsonb('starter_sets').notNull().default([]),
  keywords: jsonb('keywords').notNull().default([]),
  lastReviewedOn: text('last_reviewed_on').notNull().default(''),
  nextReviewOn: text('next_review_on').notNull().default(''),
  helpfulYes: integer('helpful_yes').notNull().default(0),
  helpfulNo: integer('helpful_no').notNull().default(0),
});

export const pubCorrections = pgTable('pub_corrections', {
  id: text('id').primaryKey(),
  publication: text('publication').notNull(),
  page: text('page').notNull().default(''),
  alsoAffects: text('also_affects').notNull().default(''),
  whatIsWrong: text('what_is_wrong').notNull(),
  whatToDoInstead: text('what_to_do_instead').notNull().default(''),
  relatedGuideSlug: text('related_guide_slug').notNull().default(''),
  status: text('status').notNull().default('Reported'),
  showOnSite: boolean('show_on_site').notNull().default(true),
  taxYear: integer('tax_year').notNull().default(2026),
  verifiedOn: text('verified_on').notNull().default(''),
  primarySources: jsonb('primary_sources').notNull().default([]),
  reportedBy: text('reported_by').notNull().default('Volunteer'),
  reportedOn: text('reported_on').notNull().default(''),
});

export const publications = pgTable('publications', {
  id: text('id').primaryKey(),
  pubCode: text('pub_code').notNull().default(''),
  title: text('title').notNull(),
  tag: text('tag').notNull().default('Current tax year'),
  note: text('note').notNull().default(''),
  externalUrl: text('external_url').notNull(),
  taxYear: integer('tax_year'),
  revisionLabel: text('revision_label').notNull().default(''),
  isCurrent: boolean('is_current').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(100),
});

export const siteLinks = pgTable('site_links', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull().default('starter-link'),
  title: text('title').notNull(),
  url: text('url').notNull(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(100),
  isActive: boolean('is_active').notNull().default(true),
});

export const efileRejectCodes = pgTable('efile_reject_codes', {
  code: text('code').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  severity: text('severity').notNull().default('common'),
  summary: text('summary').notNull(),
  fixSteps: jsonb('fix_steps').notNull().default([]),
  taxslayerPath: text('taxslayer_path').notNull().default(''),
  authorityCitation: text('authority_citation').notNull().default(''),
  authorityUrl: text('authority_url').notNull().default(''),
  relatedForms: jsonb('related_forms').notNull().default([]),
  taxYear: integer('tax_year').notNull().default(2026),
  verifiedOn: text('verified_on').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const irsLetters = pgTable('irs_letters', {
  id: text('id').primaryKey(),
  codes: jsonb('codes').notNull().default([]),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  replyNeeded: boolean('reply_needed').notNull().default(false),
  deadline: text('deadline').notNull().default(''),
  steps: jsonb('steps').notNull().default([]),
  papers: jsonb('papers').notNull().default([]),
  siteNote: text('site_note').notNull().default(''),
  keywords: jsonb('keywords').notNull().default([]),
  sources: jsonb('sources').notNull().default([]),
  verifiedOn: text('verified_on').notNull().default(''),
});

export const handouts = pgTable('handouts', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  audience: text('audience').notNull().default('client'),
  summary: text('summary').notNull(),
  volunteerNote: text('volunteer_note').notNull().default(''),
  intro: text('intro').notNull().default(''),
  sections: jsonb('sections').notNull().default([]),
  sources: jsonb('sources').notNull().default([]),
  reviewedOn: text('reviewed_on').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(100),
});

export const trainingRoles = pgTable('training_roles', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  duties: text('duties').notNull(),
  certificationGuidance: text('certification_guidance').notNull(),
  guideLabel: text('guide_label').notNull(),
  guideHref: text('guide_href').notNull(),
  steps: jsonb('steps').notNull().default([]),
  resources: jsonb('resources').notNull().default([]),
  sortOrder: integer('sort_order').notNull().default(100),
});

export const trainingTracks = pgTable('training_tracks', {
  id: text('id').primaryKey(),
  kicker: text('kicker').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  guideLabel: text('guide_label').notNull(),
  guideHref: text('guide_href').notNull(),
  sortOrder: integer('sort_order').notNull().default(100),
});

export const immigrationStatuses = pgTable('immigration_statuses', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  documents: text('documents').notNull(),
  codes: jsonb('codes').notNull().default([]),
  codeFamilies: jsonb('code_families').notNull().default([]),
  refundedPart: text('refunded_part').notNull(),
  note: text('note').notNull().default(''),
  authorityCitation: text('authority_citation').notNull().default(''),
  authorityUrl: text('authority_url').notNull().default(''),
  verifiedOn: text('verified_on').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(100),
});

export const tippedOccupations = pgTable('tipped_occupations', {
  code: text('code').primaryKey(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  examples: text('examples').notNull().default(''),
  socCodes: text('soc_codes').notNull().default(''),
  authorityCitation: text('authority_citation').notNull().default(''),
  authorityUrl: text('authority_url').notNull().default(''),
  verifiedOn: text('verified_on').notNull().default(''),
});

export const sitePages = pgTable('site_pages', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  intro: text('intro').notNull(),
  sections: jsonb('sections').notNull().default([]),
  updatedOn: text('updated_on').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(100),
});

export const searchSynonyms = pgTable('search_synonyms', {
  phrase: text('phrase').primaryKey(),
  means: jsonb('means').notNull().default([]),
});

export const partnerEvents = pgTable('partner_events', {
  id: text('id').primaryKey(),
  submittedByUserId: integer('submitted_by_user_id').references(() => users.id),
  title: text('title').notNull(),
  organizationName: text('organization_name').notNull(),
  organizationDomain: text('organization_domain').notNull().default(''),
  description: text('description').notNull(),
  startsAt: text('starts_at').notNull(),
  endsAt: text('ends_at').notNull(),
  timeZone: text('time_zone').notNull().default('America/New_York'),
  format: text('format').notNull().default('online'),
  location: text('location'),
  eventUrl: text('event_url').notNull(),
  intendedRoles: jsonb('intended_roles').notNull().default([]),
  status: text('status').notNull().default('pending'),
  reviewReason: text('review_reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  reviewedAt: timestamp('reviewed_at'),
});

export const usersRelations = relations(users, ({ many }) => ({
  partnerEvents: many(partnerEvents),
}));

export const partnerEventsRelations = relations(partnerEvents, ({ one }) => ({
  submitter: one(users, {
    fields: [partnerEvents.submittedByUserId],
    references: [users.id],
  }),
}));
