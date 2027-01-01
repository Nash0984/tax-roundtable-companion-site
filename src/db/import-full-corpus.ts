import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { DB_UPDATES } from '../../lib/db/src/update-list.ts';
import { db } from './index.ts';
import {
  efileRejectCodes,
  guides,
  handouts,
  immigrationStatuses,
  irsCalendarMilestones,
  irsLetters,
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
} from './schema.ts';

function toDateStr(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const s = String(val);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function toStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === 'string' && val.startsWith('{') && val.endsWith('}')) {
    const inner = val.slice(1, -1);
    if (!inner) return [];
    return inner.split(',').map((s) => s.replace(/^"|"$/g, ''));
  }
  return [];
}

async function main() {
  const pglite = new PGlite();
  const dbDir = path.resolve(process.cwd(), 'lib/db');

  console.log('Executing repository migrations & 54 verified seed files in-memory...');
  for (const update of DB_UPDATES) {
    if (
      update.file.includes('rag-chunks-pgvector') ||
      update.file.includes('rag-chunks-embedding-v2')
    ) {
      continue;
    }
    const fullPath = path.join(dbDir, update.file);
    const sqlText = await fs.readFile(fullPath, 'utf8');
    try {
      await pglite.exec(sqlText);
    } catch (err) {
      console.error(`Failed applying ${update.file}:`, err);
      throw err;
    }
  }
  console.log('In-memory PostgreSQL corpus built cleanly. Syncing to Cloud SQL...');

  // 1. tax_seasons
  const seasons = (await pglite.query<Record<string, unknown>>('SELECT * FROM tax_seasons')).rows;
  for (const r of seasons) {
    await db
      .insert(taxSeasons)
      .values({
        taxYear: Number(r.tax_year),
        filingSeasonYear: Number(r.filing_season_year),
        isActive: Boolean(r.is_active),
        seasonOpensOn: toDateStr(r.season_opens_on),
        filingDeadlineOn: toDateStr(r.filing_deadline_on),
        annualReviewOn: toDateStr(r.annual_review_on),
        notes: String(r.notes ?? ''),
      })
      .onConflictDoUpdate({
        target: taxSeasons.taxYear,
        set: {
          filingSeasonYear: Number(r.filing_season_year),
          isActive: Boolean(r.is_active),
          seasonOpensOn: toDateStr(r.season_opens_on),
          filingDeadlineOn: toDateStr(r.filing_deadline_on),
          annualReviewOn: toDateStr(r.annual_review_on),
          notes: String(r.notes ?? ''),
        },
      });
  }

  // 2. irs_calendar_milestones
  const milestones = (
    await pglite.query<Record<string, unknown>>('SELECT * FROM irs_calendar_milestones')
  ).rows;
  for (const r of milestones) {
    await db
      .insert(irsCalendarMilestones)
      .values({
        id: String(r.id),
        taxYear: Number(r.tax_year),
        title: String(r.title),
        milestoneDate: r.milestone_date ? toDateStr(r.milestone_date) : null,
        dateDisplay: String(r.date_display ?? ''),
        category: String(r.category),
        description: String(r.description ?? ''),
        sourceLabel: String(r.source_label ?? ''),
        sourceUrl: String(r.source_url ?? ''),
        verifiedOn: toDateStr(r.verified_on),
        sortOrder: Number(r.sort_order ?? 100),
        isActive: Boolean(r.is_active),
      })
      .onConflictDoUpdate({
        target: irsCalendarMilestones.id,
        set: {
          taxYear: Number(r.tax_year),
          title: String(r.title),
          milestoneDate: r.milestone_date ? toDateStr(r.milestone_date) : null,
          dateDisplay: String(r.date_display ?? ''),
          category: String(r.category),
          description: String(r.description ?? ''),
          sourceLabel: String(r.source_label ?? ''),
          sourceUrl: String(r.source_url ?? ''),
          verifiedOn: toDateStr(r.verified_on),
          sortOrder: Number(r.sort_order ?? 100),
          isActive: Boolean(r.is_active),
        },
      });
  }

  // 3. topic_areas
  const topics = (await pglite.query<Record<string, unknown>>('SELECT * FROM topic_areas')).rows;
  for (const r of topics) {
    await db
      .insert(topicAreas)
      .values({
        id: String(r.id),
        name: String(r.name),
        description: String(r.description ?? ''),
        section: String(r.section ?? 'tax_prep_reference'),
        sortOrder: Number(r.sort_order ?? 100),
        isActive: Boolean(r.is_active),
      })
      .onConflictDoUpdate({
        target: topicAreas.id,
        set: {
          name: String(r.name),
          description: String(r.description ?? ''),
          section: String(r.section ?? 'tax_prep_reference'),
          sortOrder: Number(r.sort_order ?? 100),
          isActive: Boolean(r.is_active),
        },
      });
  }

  // 4. starter_sets
  const starters = (await pglite.query<Record<string, unknown>>('SELECT * FROM starter_sets')).rows;
  for (const r of starters) {
    await db
      .insert(starterSets)
      .values({
        id: String(r.id),
        label: String(r.label),
        sortOrder: Number(r.sort_order ?? 100),
        isActive: Boolean(r.is_active),
      })
      .onConflictDoUpdate({
        target: starterSets.id,
        set: {
          label: String(r.label),
          sortOrder: Number(r.sort_order ?? 100),
          isActive: Boolean(r.is_active),
        },
      });
  }

  // 5. site_prompts
  const prompts = (await pglite.query<Record<string, unknown>>('SELECT * FROM site_prompts')).rows;
  for (const r of prompts) {
    await db
      .insert(sitePrompts)
      .values({
        id: String(r.id),
        placement: String(r.placement),
        label: String(r.label),
        href: String(r.href ?? ''),
        iconName: String(r.icon_name ?? 'BookOpen'),
        sortOrder: Number(r.sort_order ?? 100),
        isActive: Boolean(r.is_active),
      })
      .onConflictDoUpdate({
        target: sitePrompts.id,
        set: {
          placement: String(r.placement),
          label: String(r.label),
          href: String(r.href ?? ''),
          iconName: String(r.icon_name ?? 'BookOpen'),
          sortOrder: Number(r.sort_order ?? 100),
          isActive: Boolean(r.is_active),
        },
      });
  }

  // 6. site_settings
  const settings = (await pglite.query<Record<string, unknown>>('SELECT * FROM site_settings')).rows;
  for (const r of settings) {
    await db
      .insert(siteSettings)
      .values({
        settingKey: String(r.setting_key),
        valueText: String(r.value_text ?? ''),
        description: String(r.description ?? ''),
      })
      .onConflictDoUpdate({
        target: siteSettings.settingKey,
        set: {
          valueText: String(r.value_text ?? ''),
          description: String(r.description ?? ''),
          updatedAt: new Date(),
        },
      });
  }

  // 7. tax_parameters (joined with tax_number_topics)
  const params = (
    await pglite.query<Record<string, unknown>>(`
      SELECT p.*, COALESCE(t.topic, 'Other numbers') AS topic_name, COALESCE(t.sort_order, 100) AS topic_sort
      FROM tax_parameters p
      LEFT JOIN tax_number_topics t ON t.parameter_key = p.parameter_key
    `)
  ).rows;
  // Clear starter subset rows with non-canonical ids so we don't duplicate active params
  await db.delete(taxParameters);
  for (const r of params) {
    const stableId = `${r.parameter_key}-${r.jurisdiction}-${r.tax_year}-${r.status}`;
    await db
      .insert(taxParameters)
      .values({
        id: stableId,
        parameterKey: String(r.parameter_key),
        label: String(r.label),
        jurisdiction: String(r.jurisdiction ?? 'US-FED'),
        taxYear: Number(r.tax_year),
        effectiveFrom: toDateStr(r.effective_from),
        effectiveTo: r.effective_to ? toDateStr(r.effective_to) : null,
        valueType: String(r.value_type ?? 'currency'),
        valueNumeric: r.value_numeric !== null && r.value_numeric !== undefined ? Number(r.value_numeric) : null,
        valueText: String(r.value_text ?? ''),
        unit: String(r.unit ?? ''),
        authorityCitation: String(r.authority_citation ?? ''),
        authorityUrl: String(r.authority_url ?? ''),
        status: String(r.status ?? 'active'),
        verifiedOn: toDateStr(r.verified_on),
        notes: String(r.notes ?? ''),
        topic: String(r.topic_name ?? 'Other numbers'),
        sortOrder: Number(r.topic_sort ?? 100),
      })
      .onConflictDoUpdate({
        target: taxParameters.id,
        set: {
          label: String(r.label),
          effectiveFrom: toDateStr(r.effective_from),
          effectiveTo: r.effective_to ? toDateStr(r.effective_to) : null,
          valueType: String(r.value_type ?? 'currency'),
          valueNumeric: r.value_numeric !== null && r.value_numeric !== undefined ? Number(r.value_numeric) : null,
          valueText: String(r.value_text ?? ''),
          unit: String(r.unit ?? ''),
          authorityCitation: String(r.authority_citation ?? ''),
          authorityUrl: String(r.authority_url ?? ''),
          status: String(r.status ?? 'active'),
          verifiedOn: toDateStr(r.verified_on),
          notes: String(r.notes ?? ''),
          topic: String(r.topic_name ?? 'Other numbers'),
          sortOrder: Number(r.topic_sort ?? 100),
        },
      });
  }

  // 8. guides
  const guideRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM guides')).rows;
  for (const r of guideRows) {
    await db
      .insert(guides)
      .values({
        slug: String(r.slug),
        title: String(r.title),
        topicArea: String(r.topic_area),
        taxYear: Number(r.tax_year),
        status: String(r.status ?? 'published'),
        summary: String(r.summary ?? ''),
        shortAnswer: String(r.short_answer ?? ''),
        scope: String(r.scope ?? ''),
        sourceLine: String(r.source_line ?? ''),
        atYourSite: String(r.at_your_site ?? ''),
        optionsHeading: r.options_heading ? String(r.options_heading) : null,
        options: Array.isArray(r.options) ? r.options : [],
        sections: Array.isArray(r.sections) ? r.sections : [],
        sources: Array.isArray(r.sources) ? r.sources : [],
        referencesList: toStringArray(r.references_list),
        starterSets: toStringArray(r.starter_sets),
        keywords: toStringArray(r.keywords),
        lastReviewedOn: toDateStr(r.last_reviewed_on),
        nextReviewOn: toDateStr(r.next_review_on),
        helpfulYes: Number(r.helpful_yes ?? 0),
        helpfulNo: Number(r.helpful_no ?? 0),
      })
      .onConflictDoUpdate({
        target: guides.slug,
        set: {
          title: String(r.title),
          topicArea: String(r.topic_area),
          taxYear: Number(r.tax_year),
          status: String(r.status ?? 'published'),
          summary: String(r.summary ?? ''),
          shortAnswer: String(r.short_answer ?? ''),
          scope: String(r.scope ?? ''),
          sourceLine: String(r.source_line ?? ''),
          atYourSite: String(r.at_your_site ?? ''),
          optionsHeading: r.options_heading ? String(r.options_heading) : null,
          options: Array.isArray(r.options) ? r.options : [],
          sections: Array.isArray(r.sections) ? r.sections : [],
          sources: Array.isArray(r.sources) ? r.sources : [],
          referencesList: toStringArray(r.references_list),
          starterSets: toStringArray(r.starter_sets),
          keywords: toStringArray(r.keywords),
          lastReviewedOn: toDateStr(r.last_reviewed_on),
          nextReviewOn: toDateStr(r.next_review_on),
        },
      });
  }

  // 9. pub_corrections
  const corrRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM pub_corrections')).rows;
  for (const r of corrRows) {
    await db
      .insert(pubCorrections)
      .values({
        id: String(r.id),
        publication: String(r.publication_label ?? r.publication ?? ''),
        page: String(r.page ?? ''),
        alsoAffects: String(r.also_affects ?? ''),
        whatIsWrong: String(r.what_is_wrong ?? ''),
        whatToDoInstead: String(r.what_to_do_instead ?? ''),
        relatedGuideSlug: String(r.related_guide_slug ?? ''),
        status: String(r.status ?? 'Verified'),
        showOnSite: Boolean(r.show_on_site),
        taxYear: Number(r.tax_year ?? 2026),
        verifiedOn: toDateStr(r.verified_on),
        primarySources: Array.isArray(r.primary_sources) ? r.primary_sources : [],
        reportedBy: String(r.reported_by ?? ''),
        reportedOn: toDateStr(r.reported_on),
      })
      .onConflictDoUpdate({
        target: pubCorrections.id,
        set: {
          publication: String(r.publication_label ?? r.publication ?? ''),
          page: String(r.page ?? ''),
          alsoAffects: String(r.also_affects ?? ''),
          whatIsWrong: String(r.what_is_wrong ?? ''),
          whatToDoInstead: String(r.what_to_do_instead ?? ''),
          relatedGuideSlug: String(r.related_guide_slug ?? ''),
          status: String(r.status ?? 'Verified'),
          showOnSite: Boolean(r.show_on_site),
          taxYear: Number(r.tax_year ?? 2026),
          verifiedOn: toDateStr(r.verified_on),
          primarySources: Array.isArray(r.primary_sources) ? r.primary_sources : [],
          reportedBy: String(r.reported_by ?? ''),
          reportedOn: toDateStr(r.reported_on),
        },
      });
  }

  // 10. publications
  const pubRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM publications')).rows;
  for (const r of pubRows) {
    await db
      .insert(publications)
      .values({
        id: String(r.id),
        pubCode: String(r.pub_code ?? ''),
        title: String(r.title),
        tag: String(r.tag ?? 'Current tax year'),
        note: String(r.note ?? ''),
        externalUrl: String(r.official_url ?? ''),
        taxYear: r.tax_year !== null && r.tax_year !== undefined ? Number(r.tax_year) : null,
        revisionLabel: String(r.revision_label ?? ''),
        isCurrent: Boolean(r.is_current),
        sortOrder: Number(r.sort_order ?? 100),
      })
      .onConflictDoUpdate({
        target: publications.id,
        set: {
          pubCode: String(r.pub_code ?? ''),
          title: String(r.title),
          tag: String(r.tag ?? 'Current tax year'),
          note: String(r.note ?? ''),
          externalUrl: String(r.official_url ?? ''),
          taxYear: r.tax_year !== null && r.tax_year !== undefined ? Number(r.tax_year) : null,
          revisionLabel: String(r.revision_label ?? ''),
          isCurrent: Boolean(r.is_current),
          sortOrder: Number(r.sort_order ?? 100),
        },
      });
  }

  // 11. site_links
  const linkRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM site_links')).rows;
  for (const r of linkRows) {
    await db
      .insert(siteLinks)
      .values({
        id: String(r.id),
        kind: String(r.kind ?? 'starter-link'),
        title: String(r.title),
        url: String(r.url),
        description: String(r.description ?? ''),
        sortOrder: Number(r.sort_order ?? 100),
        isActive: Boolean(r.is_active),
      })
      .onConflictDoUpdate({
        target: siteLinks.id,
        set: {
          kind: String(r.kind ?? 'starter-link'),
          title: String(r.title),
          url: String(r.url),
          description: String(r.description ?? ''),
          sortOrder: Number(r.sort_order ?? 100),
          isActive: Boolean(r.is_active),
        },
      });
  }

  // 12. efile_reject_codes
  const rejectRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM efile_reject_codes')).rows;
  for (const r of rejectRows) {
    await db
      .insert(efileRejectCodes)
      .values({
        code: String(r.code),
        title: String(r.title),
        category: String(r.category),
        severity: String(r.severity ?? 'common'),
        summary: String(r.summary ?? ''),
        fixSteps: toStringArray(r.fix_steps),
        taxslayerPath: String(r.taxslayer_path ?? ''),
        authorityCitation: String(r.authority_citation ?? ''),
        authorityUrl: String(r.authority_url ?? ''),
        relatedForms: toStringArray(r.related_forms),
        taxYear: Number(r.tax_year ?? 2026),
        verifiedOn: toDateStr(r.verified_on),
        isActive: Boolean(r.is_active),
      })
      .onConflictDoUpdate({
        target: efileRejectCodes.code,
        set: {
          title: String(r.title),
          category: String(r.category),
          severity: String(r.severity ?? 'common'),
          summary: String(r.summary ?? ''),
          fixSteps: toStringArray(r.fix_steps),
          taxslayerPath: String(r.taxslayer_path ?? ''),
          authorityCitation: String(r.authority_citation ?? ''),
          authorityUrl: String(r.authority_url ?? ''),
          relatedForms: toStringArray(r.related_forms),
          taxYear: Number(r.tax_year ?? 2026),
          verifiedOn: toDateStr(r.verified_on),
          isActive: Boolean(r.is_active),
          updatedAt: new Date(),
        },
      });
  }

  // 13. irs_letters
  const letterRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM irs_letters WHERE is_active = true')).rows;
  for (const r of letterRows) {
    await db
      .insert(irsLetters)
      .values({
        id: String(r.id),
        codes: toStringArray(r.codes),
        title: String(r.title),
        summary: String(r.summary ?? ''),
        replyNeeded: Boolean(r.reply_needed),
        deadline: String(r.deadline ?? ''),
        steps: toStringArray(r.steps),
        papers: toStringArray(r.papers),
        siteNote: String(r.site_note ?? ''),
        keywords: toStringArray(r.keywords),
        sources: Array.isArray(r.sources) ? r.sources : [],
        verifiedOn: toDateStr(r.verified_on),
      })
      .onConflictDoUpdate({
        target: irsLetters.id,
        set: {
          codes: toStringArray(r.codes),
          title: String(r.title),
          summary: String(r.summary ?? ''),
          replyNeeded: Boolean(r.reply_needed),
          deadline: String(r.deadline ?? ''),
          steps: toStringArray(r.steps),
          papers: toStringArray(r.papers),
          siteNote: String(r.site_note ?? ''),
          keywords: toStringArray(r.keywords),
          sources: Array.isArray(r.sources) ? r.sources : [],
          verifiedOn: toDateStr(r.verified_on),
        },
      });
  }

  // 14. handouts
  const handoutRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM handouts WHERE is_active = true')).rows;
  for (const r of handoutRows) {
    await db
      .insert(handouts)
      .values({
        id: String(r.id),
        title: String(r.title),
        audience: String(r.audience ?? 'client'),
        summary: String(r.summary ?? ''),
        volunteerNote: String(r.volunteer_note ?? ''),
        intro: String(r.intro ?? ''),
        sections: Array.isArray(r.sections) ? r.sections : [],
        sources: Array.isArray(r.sources) ? r.sources : [],
        reviewedOn: toDateStr(r.reviewed_on),
        sortOrder: Number(r.sort_order ?? 100),
      })
      .onConflictDoUpdate({
        target: handouts.id,
        set: {
          title: String(r.title),
          audience: String(r.audience ?? 'client'),
          summary: String(r.summary ?? ''),
          volunteerNote: String(r.volunteer_note ?? ''),
          intro: String(r.intro ?? ''),
          sections: Array.isArray(r.sections) ? r.sections : [],
          sources: Array.isArray(r.sources) ? r.sources : [],
          reviewedOn: toDateStr(r.reviewed_on),
          sortOrder: Number(r.sort_order ?? 100),
        },
      });
  }

  // 15. training_roles (assembling steps & resources)
  const roleRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM training_roles WHERE is_active = true ORDER BY sort_order, id')).rows;
  const stepResources = (
    await pglite.query<Record<string, unknown>>(`
      SELECT tsr.step_id, sl.id, sl.title, sl.url, sl.description, sl.source_type
      FROM training_step_resources tsr
      JOIN site_links sl ON sl.id = tsr.site_link_id
      ORDER BY tsr.sort_order, sl.sort_order
    `)
  ).rows;
  const roleSteps = (
    await pglite.query<Record<string, unknown>>(`
      SELECT trs.role_id, ts.id, ts.title, ts.description, ts.stage, ts.topic, ts.is_universal
      FROM training_role_steps trs
      JOIN training_steps ts ON ts.id = trs.step_id
      WHERE ts.is_active = true
      ORDER BY trs.sort_order, ts.sort_order
    `)
  ).rows;
  const roleResources = (
    await pglite.query<Record<string, unknown>>(`
      SELECT trr.role_id, sl.id, sl.title, sl.url, sl.description, sl.source_type
      FROM training_role_resources trr
      JOIN site_links sl ON sl.id = trr.site_link_id
      WHERE sl.is_active = true
      ORDER BY trr.sort_order, sl.sort_order
    `)
  ).rows;

  for (const r of roleRows) {
    const roleId = String(r.id);
    const stepsForRole = roleSteps
      .filter((s) => String(s.role_id) === roleId)
      .map((s) => ({
        id: String(s.id),
        title: String(s.title),
        description: String(s.description ?? ''),
        stage: String(s.stage ?? 'task-learning'),
        topic: String(s.topic ?? 'general'),
        isUniversal: Boolean(s.is_universal),
        resources: stepResources
          .filter((sr) => String(sr.step_id) === String(s.id))
          .map((sr) => ({
            id: String(sr.id),
            title: String(sr.title),
            url: String(sr.url),
            description: String(sr.description ?? ''),
            sourceType: String(sr.source_type ?? 'official_irs'),
          })),
      }));
    const resourcesForRole = roleResources
      .filter((rr) => String(rr.role_id) === roleId)
      .map((rr) => ({
        id: String(rr.id),
        title: String(rr.title),
        url: String(rr.url),
        description: String(rr.description ?? ''),
        sourceType: String(rr.source_type ?? 'official_irs'),
      }));

    await db
      .insert(trainingRoles)
      .values({
        id: roleId,
        title: String(r.title),
        duties: String(r.duties ?? ''),
        certificationGuidance: String(r.certification_guidance ?? ''),
        guideLabel: String(r.guide_label ?? ''),
        guideHref: String(r.guide_href ?? ''),
        steps: stepsForRole,
        resources: resourcesForRole,
        sortOrder: Number(r.sort_order ?? 100),
      })
      .onConflictDoUpdate({
        target: trainingRoles.id,
        set: {
          title: String(r.title),
          duties: String(r.duties ?? ''),
          certificationGuidance: String(r.certification_guidance ?? ''),
          guideLabel: String(r.guide_label ?? ''),
          guideHref: String(r.guide_href ?? ''),
          steps: stepsForRole,
          resources: resourcesForRole,
          sortOrder: Number(r.sort_order ?? 100),
        },
      });
  }

  // 16. training_tracks
  const trackRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM training_tracks WHERE is_active = true')).rows;
  for (const r of trackRows) {
    await db
      .insert(trainingTracks)
      .values({
        id: String(r.id),
        kicker: String(r.kicker ?? ''),
        title: String(r.title),
        description: String(r.description ?? ''),
        guideLabel: String(r.guide_label ?? ''),
        guideHref: String(r.guide_href ?? ''),
        sortOrder: Number(r.sort_order ?? 100),
      })
      .onConflictDoUpdate({
        target: trainingTracks.id,
        set: {
          kicker: String(r.kicker ?? ''),
          title: String(r.title),
          description: String(r.description ?? ''),
          guideLabel: String(r.guide_label ?? ''),
          guideHref: String(r.guide_href ?? ''),
          sortOrder: Number(r.sort_order ?? 100),
        },
      });
  }

  // 17. immigration_statuses
  const immRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM immigration_statuses WHERE is_active = true')).rows;
  for (const r of immRows) {
    await db
      .insert(immigrationStatuses)
      .values({
        id: String(r.id),
        name: String(r.name),
        documents: String(r.documents ?? ''),
        codes: toStringArray(r.codes),
        codeFamilies: toStringArray(r.code_families),
        refundedPart: String(r.refunded_part),
        note: String(r.note ?? ''),
        authorityCitation: String(r.authority_citation ?? ''),
        authorityUrl: String(r.authority_url ?? ''),
        verifiedOn: toDateStr(r.verified_on),
        sortOrder: Number(r.sort_order ?? 100),
      })
      .onConflictDoUpdate({
        target: immigrationStatuses.id,
        set: {
          name: String(r.name),
          documents: String(r.documents ?? ''),
          codes: toStringArray(r.codes),
          codeFamilies: toStringArray(r.code_families),
          refundedPart: String(r.refunded_part),
          note: String(r.note ?? ''),
          authorityCitation: String(r.authority_citation ?? ''),
          authorityUrl: String(r.authority_url ?? ''),
          verifiedOn: toDateStr(r.verified_on),
          sortOrder: Number(r.sort_order ?? 100),
        },
      });
  }

  // 18. tipped_occupations
  const tipRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM tipped_occupations WHERE is_active = true')).rows;
  for (const r of tipRows) {
    await db
      .insert(tippedOccupations)
      .values({
        code: String(r.code),
        category: String(r.category),
        title: String(r.title),
        description: String(r.description ?? ''),
        examples: String(r.examples ?? ''),
        socCodes: String(r.soc_codes ?? ''),
        authorityCitation: String(r.authority_citation ?? ''),
        authorityUrl: String(r.authority_url ?? ''),
        verifiedOn: toDateStr(r.verified_on),
      })
      .onConflictDoUpdate({
        target: tippedOccupations.code,
        set: {
          category: String(r.category),
          title: String(r.title),
          description: String(r.description ?? ''),
          examples: String(r.examples ?? ''),
          socCodes: String(r.soc_codes ?? ''),
          authorityCitation: String(r.authority_citation ?? ''),
          authorityUrl: String(r.authority_url ?? ''),
          verifiedOn: toDateStr(r.verified_on),
        },
      });
  }

  // 19. site_pages
  const pageRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM site_pages WHERE is_active = true')).rows;
  for (const r of pageRows) {
    await db
      .insert(sitePages)
      .values({
        id: String(r.id),
        title: String(r.title),
        intro: String(r.intro ?? ''),
        sections: Array.isArray(r.sections) ? r.sections : [],
        updatedOn: toDateStr(r.updated_on),
        sortOrder: Number(r.sort_order ?? 100),
      })
      .onConflictDoUpdate({
        target: sitePages.id,
        set: {
          title: String(r.title),
          intro: String(r.intro ?? ''),
          sections: Array.isArray(r.sections) ? r.sections : [],
          updatedOn: toDateStr(r.updated_on),
          sortOrder: Number(r.sort_order ?? 100),
        },
      });
  }

  // 20. search_synonyms
  const synRows = (await pglite.query<Record<string, unknown>>('SELECT * FROM search_synonyms')).rows;
  for (const r of synRows) {
    await db
      .insert(searchSynonyms)
      .values({
        phrase: String(r.phrase),
        means: toStringArray(r.means),
      })
      .onConflictDoUpdate({
        target: searchSynonyms.phrase,
        set: {
          means: toStringArray(r.means),
        },
      });
  }

  await pglite.close();

  console.log('Full corpus sync completed successfully:', {
    taxSeasons: seasons.length,
    milestones: milestones.length,
    topics: topics.length,
    starterSets: starters.length,
    prompts: prompts.length,
    settings: settings.length,
    taxParameters: params.length,
    guides: guideRows.length,
    corrections: corrRows.length,
    publications: pubRows.length,
    links: linkRows.length,
    rejectCodes: rejectRows.length,
    letters: letterRows.length,
    handouts: handoutRows.length,
    trainingRoles: roleRows.length,
    trainingTracks: trackRows.length,
    immigrationStatuses: immRows.length,
    tippedOccupations: tipRows.length,
    sitePages: pageRows.length,
    searchSynonyms: synRows.length,
  });
  process.exit(0);
}

main().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});
