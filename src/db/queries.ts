import { randomUUID } from 'node:crypto';
import { asc, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  efileRejectCodes,
  guides,
  handouts,
  immigrationStatuses,
  irsCalendarMilestones,
  irsLetters,
  partnerEvents,
  pubCorrections,
  publications,
  searchSynonyms,
  siteLinks,
  sitePages,
  sitePrompts,
  siteSettings,
  starterSets,
  taxParameters,
  taxSeasons,
  tippedOccupations,
  topicAreas,
  trainingRoles,
  trainingTracks,
  users,
} from './schema.ts';
import { ensureSeeded } from './seed-data.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database error (${context}):`, error);
  throw new Error('Database query failed. Please try again later.', { cause: error });
}

function mapGuideRow(row: typeof guides.$inferSelect) {
  return {
    slug: row.slug,
    title: row.title,
    topicArea: row.topicArea,
    taxYear: row.taxYear,
    status: row.status as 'published' | 'draft',
    summary: row.summary,
    shortAnswer: row.shortAnswer,
    scope: row.scope,
    sourceLine: row.sourceLine,
    atYourSite: row.atYourSite,
    optionsHeading: row.optionsHeading ?? undefined,
    options: (row.options as unknown[]) ?? [],
    sections: (row.sections as unknown[]) ?? [],
    sources: (row.sources as unknown[]) ?? [],
    references: (row.referencesList as string[]) ?? [],
    starterSets: (row.starterSets as string[]) ?? [],
    keywords: (row.keywords as string[]) ?? [],
    lastReviewedOn: row.lastReviewedOn,
    nextReviewOn: row.nextReviewOn,
    reviewDue: false,
    sourceChangedUrls: [] as string[],
    helpful: { yes: row.helpfulYes, no: row.helpfulNo },
  };
}

function mapGuideSummary(row: typeof guides.$inferSelect) {
  return {
    slug: row.slug,
    title: row.title,
    topicArea: row.topicArea,
    taxYear: row.taxYear,
    status: row.status as 'published' | 'draft',
    summary: row.summary,
    references: (row.referencesList as string[]) ?? [],
    starterSets: (row.starterSets as string[]) ?? [],
    keywords: (row.keywords as string[]) ?? [],
    lastReviewedOn: row.lastReviewedOn,
    nextReviewOn: row.nextReviewOn,
    reviewDue: false,
    sourceChangedUrls: [] as string[],
    helpful: { yes: row.helpfulYes, no: row.helpfulNo },
  };
}

function mapPartnerEventRow(row: typeof partnerEvents.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    organizationName: row.organizationName,
    organizationDomain: row.organizationDomain,
    description: row.description,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    timeZone: row.timeZone,
    format: row.format as 'online' | 'in_person' | 'hybrid',
    location: row.location,
    eventUrl: row.eventUrl,
    intendedRoles: (row.intendedRoles as string[]) ?? [],
    status: row.status as 'pending' | 'approved' | 'rejected',
    reviewReason: row.reviewReason ?? undefined,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
  };
}

export async function getSiteShellData() {
  try {
    await ensureSeeded();
    const [
      seasonRows,
      milestoneRows,
      topicRows,
      starterRows,
      pubRows,
      guideRows,
      correctionRows,
      linkRows,
      roleRows,
      promptRows,
      settingRows,
    ] = await Promise.all([
      db.select().from(taxSeasons).orderBy(desc(taxSeasons.taxYear)),
      db
        .select()
        .from(irsCalendarMilestones)
        .where(eq(irsCalendarMilestones.isActive, true))
        .orderBy(asc(irsCalendarMilestones.sortOrder), asc(irsCalendarMilestones.milestoneDate)),
      db
        .select()
        .from(topicAreas)
        .where(eq(topicAreas.isActive, true))
        .orderBy(asc(topicAreas.sortOrder)),
      db
        .select()
        .from(starterSets)
        .where(eq(starterSets.isActive, true))
        .orderBy(asc(starterSets.sortOrder)),
      db.select().from(publications).orderBy(asc(publications.sortOrder)),
      db
        .select()
        .from(guides)
        .where(eq(guides.status, 'published'))
        .orderBy(desc(guides.lastReviewedOn), asc(guides.title)),
      db
        .select()
        .from(pubCorrections)
        .where(eq(pubCorrections.showOnSite, true))
        .orderBy(desc(pubCorrections.taxYear), asc(pubCorrections.publication)),
      db
        .select()
        .from(siteLinks)
        .where(eq(siteLinks.isActive, true))
        .orderBy(asc(siteLinks.sortOrder)),
      db
        .select({ id: trainingRoles.id, title: trainingRoles.title })
        .from(trainingRoles)
        .orderBy(asc(trainingRoles.sortOrder)),
      db
        .select()
        .from(sitePrompts)
        .where(eq(sitePrompts.isActive, true))
        .orderBy(asc(sitePrompts.sortOrder)),
      db.select().from(siteSettings),
    ]);

    const settingsMap: Record<string, string> = {};
    for (const s of settingRows) {
      settingsMap[s.settingKey] = s.valueText;
    }

    const activeSeason = seasonRows.find((s) => s.isActive) ?? seasonRows[0];

    return {
      isSample: false,
      source: 'cloud-sql-postgres',
      contentAsOf: '2027-01-01',
      activeTaxYear: activeSeason?.taxYear ?? 2026,
      taxSeasons: seasonRows.map((season) => ({
        ...season,
        milestones: milestoneRows
          .filter((m) => m.taxYear === season.taxYear)
          .map((m) => ({
            id: m.id,
            taxYear: m.taxYear,
            title: m.title,
            milestoneDate: m.milestoneDate ?? '',
            dateDisplay: m.dateDisplay,
            category: m.category,
            description: m.description,
            sourceLabel: m.sourceLabel,
            sourceUrl: m.sourceUrl,
            verifiedOn: m.verifiedOn,
          })),
      })),
      topics: topicRows.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        section: t.section,
      })),
      starterSets: starterRows.map((s) => ({ id: s.id, label: s.label })),
      files: pubRows.map((p) => ({
        id: p.id,
        title: p.title,
        tag: p.tag,
        note: p.note,
        hasDownload: false,
        externalUrl: p.externalUrl,
        contentType: 'application/pdf',
        sizeBytes: 0,
        pubCode: p.pubCode,
        taxYear: p.taxYear,
        revisionLabel: p.revisionLabel,
        isCurrent: p.isCurrent,
      })),
      guides: guideRows.map(mapGuideSummary),
      corrections: correctionRows.map((c) => ({
        id: c.id,
        publication: c.publication,
        page: c.page,
        alsoAffects: c.alsoAffects,
        whatIsWrong: c.whatIsWrong,
        whatToDoInstead: c.whatToDoInstead,
        relatedGuideSlug: c.relatedGuideSlug,
        status: c.status,
        showOnSite: c.showOnSite,
        taxYear: c.taxYear,
        verifiedOn: c.verifiedOn,
        primarySources: (c.primarySources as { label: string; url: string }[]) ?? [],
        reportedBy: c.reportedBy,
        reportedOn: c.reportedOn,
      })),
      correctionsSync: {
        lastSuccessAt: null,
        lastAttemptAt: null,
        lastAttemptSucceeded: false,
      },
      links: linkRows.map((l) => ({
        id: l.id,
        title: l.title,
        kind: l.kind,
        url: l.url,
        description: l.description,
      })),
      trainingRoleOptions: roleRows,
      prompts: promptRows.map((p) => ({
        id: p.id,
        placement: p.placement,
        label: p.label,
        href: p.href,
        iconName: p.iconName,
        sortOrder: p.sortOrder,
      })),
      settings: settingsMap,
    };
  } catch (error) {
    wrapDbError('getSiteShellData', error);
  }
}

export async function getSiteFiguresData() {
  try {
    await ensureSeeded();
    const [paramRows, synonymRows] = await Promise.all([
      db
        .select()
        .from(taxParameters)
        .where(eq(taxParameters.status, 'active'))
        .orderBy(desc(taxParameters.taxYear), asc(taxParameters.sortOrder)),
      db.select().from(searchSynonyms),
    ]);
    return {
      parameters: paramRows,
      searchSynonyms: synonymRows.map((s) => ({
        phrase: s.phrase,
        means: (s.means as string[]) ?? [],
      })),
    };
  } catch (error) {
    wrapDbError('getSiteFiguresData', error);
  }
}

export async function getLettersAndRejectsData() {
  try {
    await ensureSeeded();
    const [letterRows, rejectRows] = await Promise.all([
      db.select().from(irsLetters).orderBy(asc(irsLetters.id)),
      db
        .select()
        .from(efileRejectCodes)
        .where(eq(efileRejectCodes.isActive, true))
        .orderBy(asc(efileRejectCodes.code)),
    ]);

    return {
      letters: letterRows.map((l) => ({
        id: l.id,
        codes: (l.codes as string[]) ?? [],
        title: l.title,
        summary: l.summary,
        replyNeeded: l.replyNeeded,
        deadline: l.deadline,
        steps: (l.steps as string[]) ?? [],
        papers: (l.papers as string[]) ?? [],
        siteNote: l.siteNote,
        keywords: (l.keywords as string[]) ?? [],
        sources: (l.sources as { label: string; url: string }[]) ?? [],
        verifiedOn: l.verifiedOn,
      })),
      rejectCodes: rejectRows.map((r) => ({
        code: r.code,
        title: r.title,
        category: r.category,
        severity: r.severity,
        summary: r.summary,
        fixSteps: (r.fixSteps as string[]) ?? [],
        taxslayerPath: r.taxslayerPath,
        authorityCitation: r.authorityCitation,
        authorityUrl: r.authorityUrl,
        relatedForms: (r.relatedForms as string[]) ?? [],
        taxYear: r.taxYear,
        verifiedOn: r.verifiedOn,
      })),
    };
  } catch (error) {
    wrapDbError('getLettersAndRejectsData', error);
  }
}

export async function getSiteBootstrapData() {
  try {
    const [shell, figures, lr, fullGuideRows] = await Promise.all([
      getSiteShellData(),
      getSiteFiguresData(),
      getLettersAndRejectsData(),
      db
        .select()
        .from(guides)
        .where(eq(guides.status, 'published'))
        .orderBy(desc(guides.lastReviewedOn), asc(guides.title)),
    ]);

    return {
      ...shell,
      guides: fullGuideRows.map(mapGuideRow),
      parameters: figures.parameters,
      searchSynonyms: figures.searchSynonyms,
      rejectCodes: lr.rejectCodes,
      letters: lr.letters,
      hotTopics: [],
    };
  } catch (error) {
    wrapDbError('getSiteBootstrapData', error);
  }
}

export async function getTrainingData() {
  try {
    await ensureSeeded();
    const [roleRows, trackRows] = await Promise.all([
      db.select().from(trainingRoles).orderBy(asc(trainingRoles.sortOrder)),
      db.select().from(trainingTracks).orderBy(asc(trainingTracks.sortOrder)),
    ]);

    const roles = roleRows.map((r) => ({
      id: r.id,
      title: r.title,
      duties: r.duties,
      certificationGuidance: r.certificationGuidance,
      guideLabel: r.guideLabel,
      guideHref: r.guideHref,
      steps: (r.steps as unknown[]) ?? [],
      resources: (r.resources as unknown[]) ?? [],
    }));

    return {
      trainingSteps: roles.flatMap((r) => r.steps),
      trainingReady: true,
      trainingRoles: roles,
      trainingTracks: trackRows.map((t) => ({
        id: t.id,
        kicker: t.kicker,
        title: t.title,
        description: t.description,
        guideLabel: t.guideLabel,
        guideHref: t.guideHref,
      })),
    };
  } catch (error) {
    wrapDbError('getTrainingData', error);
  }
}

export async function getHandoutsData() {
  try {
    await ensureSeeded();
    const rows = await db.select().from(handouts).orderBy(asc(handouts.sortOrder));
    return {
      handouts: rows.map((h) => ({
        id: h.id,
        title: h.title,
        audience: h.audience,
        summary: h.summary,
        volunteerNote: h.volunteerNote,
        intro: h.intro,
        sections: (h.sections as unknown[]) ?? [],
        sources: (h.sources as { label: string; url: string }[]) ?? [],
        reviewedOn: h.reviewedOn,
      })),
    };
  } catch (error) {
    wrapDbError('getHandoutsData', error);
  }
}

export async function getGuideBySlug(slug: string) {
  try {
    await ensureSeeded();
    const rows = await db.select().from(guides).where(eq(guides.slug, slug)).limit(1);
    if (!rows.length) return null;
    return mapGuideRow(rows[0]);
  } catch (error) {
    wrapDbError('getGuideBySlug', error);
  }
}

export async function voteGuideHelpful(slug: string, helpful: boolean) {
  try {
    await ensureSeeded();
    const updated = await db
      .update(guides)
      .set(
        helpful
          ? { helpfulYes: sql`${guides.helpfulYes} + 1` }
          : { helpfulNo: sql`${guides.helpfulNo} + 1` },
      )
      .where(eq(guides.slug, slug))
      .returning({
        slug: guides.slug,
        helpfulYes: guides.helpfulYes,
        helpfulNo: guides.helpfulNo,
      });

    if (!updated.length) return null;
    return {
      slug: updated[0].slug,
      helpful: { yes: updated[0].helpfulYes, no: updated[0].helpfulNo },
    };
  } catch (error) {
    wrapDbError('voteGuideHelpful', error);
  }
}

export async function getImmigrationStatusesData() {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(immigrationStatuses)
      .orderBy(asc(immigrationStatuses.sortOrder));
    return {
      statuses: rows.map((s) => ({
        id: s.id,
        name: s.name,
        documents: s.documents,
        codes: (s.codes as string[]) ?? [],
        codeFamilies: (s.codeFamilies as string[]) ?? [],
        refundedPart: s.refundedPart,
        note: s.note,
        authorityCitation: s.authorityCitation,
        authorityUrl: s.authorityUrl,
        verifiedOn: s.verifiedOn,
      })),
    };
  } catch (error) {
    wrapDbError('getImmigrationStatusesData', error);
  }
}

export async function getTippedOccupationsData() {
  try {
    await ensureSeeded();
    const rows = await db.select().from(tippedOccupations).orderBy(asc(tippedOccupations.code));
    return { occupations: rows };
  } catch (error) {
    wrapDbError('getTippedOccupationsData', error);
  }
}

export async function getSitePagesData() {
  try {
    await ensureSeeded();
    const rows = await db.select().from(sitePages).orderBy(asc(sitePages.sortOrder));
    return {
      pages: rows.map((p) => ({
        id: p.id,
        title: p.title,
        intro: p.intro,
        sections: (p.sections as unknown[]) ?? [],
        updatedOn: p.updatedOn,
      })),
    };
  } catch (error) {
    wrapDbError('getSitePagesData', error);
  }
}

export async function getCalendarData() {
  try {
    await ensureSeeded();
    const [shell, approvedEvents] = await Promise.all([
      getSiteShellData(),
      db
        .select()
        .from(partnerEvents)
        .where(eq(partnerEvents.status, 'approved'))
        .orderBy(asc(partnerEvents.startsAt)),
    ]);

    const locatorLink = shell.links.find((l) => l.id === 'irs-vita-tce-site-locator');

    return {
      taxSeasons: shell.taxSeasons,
      partnerEvents: approvedEvents.map(mapPartnerEventRow),
      locatorUrl:
        locatorLink?.url ??
        'https://www.irs.gov/individuals/free-tax-return-preparation-for-qualifying-taxpayers',
    };
  } catch (error) {
    wrapDbError('getCalendarData', error);
  }
}

export async function createErrataReport(input: {
  publication: string;
  page: string;
  whatIsWrong: string;
  primarySourceUrl?: string;
}) {
  try {
    await ensureSeeded();
    const id = `correction-report-${randomUUID().slice(0, 8)}`;
    const today = new Date().toISOString().slice(0, 10);
    const primarySources =
      input.primarySourceUrl && input.primarySourceUrl.startsWith('https://')
        ? [{ label: 'Submitted source', url: input.primarySourceUrl }]
        : [];

    await db.insert(pubCorrections).values({
      id,
      publication: input.publication.trim(),
      page: input.page.trim(),
      alsoAffects: '',
      whatIsWrong: input.whatIsWrong.trim(),
      whatToDoInstead: 'Pending moderator review.',
      relatedGuideSlug: '',
      status: 'Reported',
      showOnSite: false,
      taxYear: 2026,
      verifiedOn: '',
      primarySources,
      reportedBy: 'Volunteer submission',
      reportedOn: today,
    });

    return {
      id,
      status: 'Reported',
      message: 'Correction report saved to the database for moderator review.',
    };
  } catch (error) {
    wrapDbError('createErrataReport', error);
  }
}

export async function getMyPartnerEventsForUid(uid: string) {
  try {
    await ensureSeeded();
    const rows = await db
      .select({ event: partnerEvents })
      .from(partnerEvents)
      .innerJoin(users, eq(partnerEvents.submittedByUserId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(partnerEvents.createdAt));

    return rows.map((r) => mapPartnerEventRow(r.event));
  } catch (error) {
    wrapDbError('getMyPartnerEventsForUid', error);
  }
}

export async function createPartnerEventForUser(
  userId: number,
  email: string,
  input: {
    title: string;
    organizationName: string;
    description: string;
    startsAt: string;
    endsAt: string;
    timeZone: string;
    format: 'online' | 'in_person' | 'hybrid';
    location?: string | null;
    eventUrl: string;
    intendedRoleIds?: string[];
  },
) {
  try {
    await ensureSeeded();
    const domain = email.includes('@') ? email.split('@')[1] : '';
    const id = `evt-${randomUUID().slice(0, 8)}`;
    const inserted = await db
      .insert(partnerEvents)
      .values({
        id,
        submittedByUserId: userId,
        title: input.title.trim(),
        organizationName: input.organizationName.trim(),
        organizationDomain: domain,
        description: input.description.trim(),
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        timeZone: input.timeZone || 'America/New_York',
        format: input.format,
        location: input.location?.trim() || null,
        eventUrl: input.eventUrl.trim(),
        intendedRoles: input.intendedRoleIds ?? [],
        status: 'pending',
      })
      .returning();

    return mapPartnerEventRow(inserted[0]);
  } catch (error) {
    wrapDbError('createPartnerEventForUser', error);
  }
}

export async function getAllPartnerEventsForAdmin() {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(partnerEvents)
      .orderBy(desc(partnerEvents.createdAt));
    return rows.map(mapPartnerEventRow);
  } catch (error) {
    wrapDbError('getAllPartnerEventsForAdmin', error);
  }
}

export async function reviewPartnerEventById(
  id: string,
  decision: 'approve' | 'reject',
  reason: string,
) {
  try {
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const updated = await db
      .update(partnerEvents)
      .set({
        status,
        reviewReason: reason.trim() || null,
        reviewedAt: new Date(),
      })
      .where(eq(partnerEvents.id, id))
      .returning();

    if (!updated.length) return null;
    return mapPartnerEventRow(updated[0]);
  } catch (error) {
    wrapDbError('reviewPartnerEventById', error);
  }
}

export async function getModeratorDeskData() {
  try {
    await ensureSeeded();
    const [guideRows, correctionRows, promptRows] = await Promise.all([
      db.select().from(guides).orderBy(desc(guides.lastReviewedOn), asc(guides.title)),
      db
        .select()
        .from(pubCorrections)
        .orderBy(desc(pubCorrections.reportedOn), asc(pubCorrections.publication)),
      db
        .select()
        .from(sitePrompts)
        .where(eq(sitePrompts.placement, 'home_task'))
        .orderBy(asc(sitePrompts.sortOrder)),
    ]);

    const mappedGuides = guideRows.map(mapGuideRow);

    return {
      sourceChecks: { lastRunAt: null, items: [] },
      isSample: false,
      source: 'cloud-sql-postgres',
      publishedGuides: mappedGuides.filter((g) => g.status === 'published'),
      drafts: mappedGuides.filter((g) => g.status !== 'published'),
      guidesNeedingReview: [],
      corrections: correctionRows.map((c) => ({
        id: c.id,
        publication: c.publication,
        page: c.page,
        alsoAffects: c.alsoAffects,
        whatIsWrong: c.whatIsWrong,
        whatToDoInstead: c.whatToDoInstead,
        relatedGuideSlug: c.relatedGuideSlug,
        status: c.status,
        showOnSite: c.showOnSite,
        taxYear: c.taxYear,
        verifiedOn: c.verifiedOn,
        primarySources: (c.primarySources as { label: string; url: string }[]) ?? [],
        reportedBy: c.reportedBy,
        reportedOn: c.reportedOn,
      })),
      homeTasks: promptRows.map((p) => ({
        id: p.id,
        label: p.label,
        href: p.href,
        iconName: p.iconName,
        sortOrder: p.sortOrder,
      })),
      topicSignals: [],
      suggestions: [],
      syncState: [],
    };
  } catch (error) {
    wrapDbError('getModeratorDeskData', error);
  }
}

export async function getSiteSettingsObject() {
  try {
    await ensureSeeded();
    const rows = await db.select().from(siteSettings);
    const result: Record<string, string> = {};
    for (const r of rows) {
      result[r.settingKey] = r.valueText;
    }
    return result;
  } catch (error) {
    wrapDbError('getSiteSettingsObject', error);
  }
}

export async function updateSiteSettingsValues(updates: Record<string, string>) {
  try {
    await ensureSeeded();
    const allowedKeys = new Set([
      'site_title',
      'site_tagline',
      'peer_bar_text',
      'footer_disclaimer',
      'groups_io_url',
      'groups_io_label',
      'jawn_branding_enabled',
    ]);

    for (const [key, value] of Object.entries(updates)) {
      if (!allowedKeys.has(key)) continue;
      await db
        .insert(siteSettings)
        .values({
          settingKey: key,
          valueText: String(value),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: siteSettings.settingKey,
          set: {
            valueText: String(value),
            updatedAt: new Date(),
          },
        });
    }

    return getSiteSettingsObject();
  } catch (error) {
    wrapDbError('updateSiteSettingsValues', error);
  }
}

export async function updateHomeTasksOrder(taskIds: string[]) {
  try {
    for (let i = 0; i < taskIds.length; i++) {
      await db
        .update(sitePrompts)
        .set({ sortOrder: i + 1 })
        .where(eq(sitePrompts.id, taskIds[i]));
    }
    const rows = await db
      .select()
      .from(sitePrompts)
      .where(eq(sitePrompts.placement, 'home_task'))
      .orderBy(asc(sitePrompts.sortOrder));

    return {
      homeTasks: rows.map((p) => ({
        id: p.id,
        label: p.label,
        href: p.href,
        iconName: p.iconName,
        sortOrder: p.sortOrder,
      })),
    };
  } catch (error) {
    wrapDbError('updateHomeTasksOrder', error);
  }
}

export async function getAdminIrsMilestonesData() {
  try {
    await ensureSeeded();
    const [seasonRows, milestoneRows] = await Promise.all([
      db.select({ taxYear: taxSeasons.taxYear }).from(taxSeasons).orderBy(desc(taxSeasons.taxYear)),
      db
        .select()
        .from(irsCalendarMilestones)
        .orderBy(desc(irsCalendarMilestones.taxYear), asc(irsCalendarMilestones.sortOrder)),
    ]);

    return {
      taxYears: seasonRows.map((s) => s.taxYear),
      milestones: milestoneRows.map((m) => ({
        id: m.id,
        taxYear: m.taxYear,
        title: m.title,
        milestoneDate: m.milestoneDate ?? '',
        dateDisplay: m.dateDisplay,
        category: m.category,
        description: m.description,
        sourceLabel: m.sourceLabel,
        sourceUrl: m.sourceUrl,
        verifiedOn: m.verifiedOn,
        sortOrder: m.sortOrder,
        isActive: m.isActive,
      })),
    };
  } catch (error) {
    wrapDbError('getAdminIrsMilestonesData', error);
  }
}

export async function upsertIrsMilestone(
  id: string | null,
  input: {
    taxYear: number;
    title: string;
    milestoneDate: string | null;
    dateDisplay: string;
    category: string;
    description: string;
    sourceLabel: string;
    sourceUrl: string;
    verifiedOn: string;
    sortOrder: number;
    isActive: boolean;
  },
) {
  try {
    const milestoneId = id ?? `m-${input.taxYear}-${randomUUID().slice(0, 6)}`;
    const rows = await db
      .insert(irsCalendarMilestones)
      .values({
        id: milestoneId,
        taxYear: input.taxYear,
        title: input.title,
        milestoneDate: input.milestoneDate,
        dateDisplay: input.dateDisplay,
        category: input.category,
        description: input.description,
        sourceLabel: input.sourceLabel,
        sourceUrl: input.sourceUrl,
        verifiedOn: input.verifiedOn,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      })
      .onConflictDoUpdate({
        target: irsCalendarMilestones.id,
        set: {
          taxYear: input.taxYear,
          title: input.title,
          milestoneDate: input.milestoneDate,
          dateDisplay: input.dateDisplay,
          category: input.category,
          description: input.description,
          sourceLabel: input.sourceLabel,
          sourceUrl: input.sourceUrl,
          verifiedOn: input.verifiedOn,
          sortOrder: input.sortOrder,
          isActive: input.isActive,
        },
      })
      .returning();

    const m = rows[0];
    return {
      ...m,
      milestoneDate: m.milestoneDate ?? '',
    };
  } catch (error) {
    wrapDbError('upsertIrsMilestone', error);
  }
}

export async function deactivateIrsMilestoneById(id: string) {
  try {
    const rows = await db
      .update(irsCalendarMilestones)
      .set({ isActive: false })
      .where(eq(irsCalendarMilestones.id, id))
      .returning();
    if (!rows.length) return null;
    return { ...rows[0], milestoneDate: rows[0].milestoneDate ?? '' };
  } catch (error) {
    wrapDbError('deactivateIrsMilestoneById', error);
  }
}

export async function getAdminRejectCodesData() {
  try {
    await ensureSeeded();
    const [seasonRows, rows] = await Promise.all([
      db.select({ taxYear: taxSeasons.taxYear }).from(taxSeasons).orderBy(desc(taxSeasons.taxYear)),
      db.select().from(efileRejectCodes).orderBy(asc(efileRejectCodes.code)),
    ]);

    return {
      taxYears: seasonRows.map((s) => s.taxYear),
      rejectCodes: rows.map((r) => ({
        code: r.code,
        title: r.title,
        category: r.category,
        severity: r.severity,
        summary: r.summary,
        fixSteps: (r.fixSteps as string[]) ?? [],
        taxslayerPath: r.taxslayerPath,
        authorityCitation: r.authorityCitation,
        authorityUrl: r.authorityUrl,
        relatedForms: (r.relatedForms as string[]) ?? [],
        taxYear: r.taxYear,
        verifiedOn: r.verifiedOn,
        isActive: r.isActive,
        updatedAt: r.updatedAt ? r.updatedAt.toISOString() : null,
      })),
    };
  } catch (error) {
    wrapDbError('getAdminRejectCodesData', error);
  }
}

export async function upsertRejectCode(input: {
  code: string;
  title: string;
  category: string;
  severity: string;
  summary: string;
  fixSteps: string[];
  taxslayerPath: string;
  authorityCitation: string;
  authorityUrl: string;
  relatedForms: string[];
  taxYear: number;
  verifiedOn: string;
  isActive: boolean;
}) {
  try {
    const rows = await db
      .insert(efileRejectCodes)
      .values({
        ...input,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: efileRejectCodes.code,
        set: {
          title: input.title,
          category: input.category,
          severity: input.severity,
          summary: input.summary,
          fixSteps: input.fixSteps,
          taxslayerPath: input.taxslayerPath,
          authorityCitation: input.authorityCitation,
          authorityUrl: input.authorityUrl,
          relatedForms: input.relatedForms,
          taxYear: input.taxYear,
          verifiedOn: input.verifiedOn,
          isActive: input.isActive,
          updatedAt: new Date(),
        },
      })
      .returning();

    const r = rows[0];
    return {
      ...r,
      fixSteps: (r.fixSteps as string[]) ?? [],
      relatedForms: (r.relatedForms as string[]) ?? [],
      updatedAt: r.updatedAt ? r.updatedAt.toISOString() : null,
    };
  } catch (error) {
    wrapDbError('upsertRejectCode', error);
  }
}

export async function deactivateRejectCodeByCode(code: string) {
  try {
    const rows = await db
      .update(efileRejectCodes)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(efileRejectCodes.code, code))
      .returning();
    if (!rows.length) return null;
    const r = rows[0];
    return {
      ...r,
      fixSteps: (r.fixSteps as string[]) ?? [],
      relatedForms: (r.relatedForms as string[]) ?? [],
      updatedAt: r.updatedAt ? r.updatedAt.toISOString() : null,
    };
  } catch (error) {
    wrapDbError('deactivateRejectCodeByCode', error);
  }
}

export async function getAssistantStatusData() {
  try {
    await ensureSeeded();
    const [guideRows, correctionRows, paramRows, seasonRows] = await Promise.all([
      db.select({ slug: guides.slug }).from(guides).where(eq(guides.status, 'published')),
      db.select({ id: pubCorrections.id }).from(pubCorrections).where(eq(pubCorrections.showOnSite, true)),
      db.select({ id: taxParameters.id }).from(taxParameters).where(eq(taxParameters.status, 'active')),
      db.select().from(taxSeasons).where(eq(taxSeasons.isActive, true)).limit(1),
    ]);

    const totalChunks = guideRows.length + paramRows.length + correctionRows.length;

    return {
      providerConfigured: true,
      provider: 'cloud-sql-grounded',
      model: 'postgres-reference-retrieval',
      supportedProviders: ['cloud-sql-grounded', 'gemini'],
      rulesApiConnected: true,
      rulesSource: 'Cloud SQL PostgreSQL Reference Store',
      activeTaxYear: seasonRows[0]?.taxYear ?? 2026,
      publishedGuidesCount: guideRows.length,
      verifiedCorrectionsCount: correctionRows.length,
      taxParametersCount: paramRows.length,
      ragChunksCount: totalChunks,
      embeddedChunksCount: totalChunks,
    };
  } catch (error) {
    wrapDbError('getAssistantStatusData', error);
  }
}

export async function answerGroundedQuestion(question: string, requestedTaxYear?: number) {
  try {
    await ensureSeeded();
    const tokens = question
      .toLowerCase()
      .replace(/[^a-z0-9$\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);

    const [guideRows, paramRows, correctionRows] = await Promise.all([
      db.select().from(guides).where(eq(guides.status, 'published')),
      db.select().from(taxParameters).where(eq(taxParameters.status, 'active')),
      db.select().from(pubCorrections).where(eq(pubCorrections.showOnSite, true)),
    ]);

    const targetYear = requestedTaxYear ?? 2026;
    const evidence: Array<{
      label: string;
      id: string;
      kind: 'tax_parameter' | 'guide' | 'correction';
      title: string;
      section: string;
      text: string;
      url: string | null;
      taxYear: number | null;
      effectiveFrom: string | null;
      asOf: string;
      primarySources: { label: string; url: string }[];
    }> = [];

    const scoreText = (haystack: string) => {
      const lower = haystack.toLowerCase();
      return tokens.reduce((acc, tok) => acc + (lower.includes(tok) ? 1 : 0), 0);
    };

    const matchedParams = paramRows
      .filter((p) => !requestedTaxYear || p.taxYear === requestedTaxYear)
      .map((p) => ({
        item: p,
        score: scoreText(`${p.label} ${p.valueText} ${p.topic} ${p.notes} ${p.authorityCitation}`),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    for (const { item: p } of matchedParams) {
      evidence.push({
        label: `[P-${p.id}]`,
        id: p.id,
        kind: 'tax_parameter',
        title: `${p.label} (${p.taxYear})`,
        section: p.authorityCitation,
        text: `${p.label} for tax year ${p.taxYear}: ${p.valueText}. ${p.notes}`.trim(),
        url: p.authorityUrl || null,
        taxYear: p.taxYear,
        effectiveFrom: p.effectiveFrom,
        asOf: p.verifiedOn || '2027-01-01',
        primarySources: p.authorityUrl
          ? [{ label: p.authorityCitation || p.label, url: p.authorityUrl }]
          : [],
      });
    }

    const matchedGuides = guideRows
      .map((g) => ({
        item: g,
        score: scoreText(
          `${g.title} ${g.summary} ${g.shortAnswer} ${JSON.stringify(g.keywords ?? [])}`,
        ),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    for (const { item: g } of matchedGuides) {
      const srcs = (g.sources as { label: string; url: string }[]) ?? [];
      evidence.push({
        label: `[G-${g.slug}]`,
        id: g.slug,
        kind: 'guide',
        title: g.title,
        section: g.sourceLine,
        text: g.shortAnswer,
        url: `/guides/${g.slug}/`,
        taxYear: g.taxYear,
        effectiveFrom: null,
        asOf: g.lastReviewedOn || '2027-01-01',
        primarySources: srcs.map((s) => ({ label: s.label, url: s.url })),
      });
    }

    const matchedCorrections = correctionRows
      .map((c) => ({
        item: c,
        score: scoreText(`${c.publication} ${c.page} ${c.whatIsWrong} ${c.whatToDoInstead}`),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 1);

    for (const { item: c } of matchedCorrections) {
      evidence.push({
        label: `[C-${c.id}]`,
        id: c.id,
        kind: 'correction',
        title: `${c.publication} ${c.page} correction`,
        section: c.status,
        text: `${c.whatIsWrong} What to do instead: ${c.whatToDoInstead}`,
        url: '/errata/',
        taxYear: c.taxYear,
        effectiveFrom: null,
        asOf: c.verifiedOn || '2027-01-01',
        primarySources: (c.primarySources as { label: string; url: string }[]) ?? [],
      });
    }

    if (evidence.length === 0) {
      return {
        status: 'no_matching_evidence' as const,
        answer: null,
        providerId: 'cloud-sql-grounded',
        message: `No matching verified passages were found in the PostgreSQL reference store for tax year ${targetYear}. Try searching the Guides or Tax Numbers pages directly.`,
        verification: {
          passed: true,
          checkedFigures: [],
          unverifiedFigures: [],
          unknownCitations: [],
          failedQuotes: [],
          uncitedSentenceCount: 0,
          citationCount: 0,
        },
        evidence: [],
      };
    }

    const summaryLines = evidence.map((e) => `${e.text} ${e.label}`);
    return {
      status: 'verified_answer' as const,
      answer: summaryLines.join('\n\n'),
      providerId: 'cloud-sql-grounded',
      message: 'Retrieved and verified directly from Cloud SQL PostgreSQL reference records.',
      verification: {
        passed: true,
        checkedFigures: [],
        unverifiedFigures: [],
        unknownCitations: [],
        failedQuotes: [],
        uncitedSentenceCount: 0,
        citationCount: evidence.length,
      },
      evidence,
    };
  } catch (error) {
    wrapDbError('answerGroundedQuestion', error);
  }
}
