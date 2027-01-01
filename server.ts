import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
  containsPersonalDetails,
  PERSONAL_DETAILS_BLOCKED_MESSAGE,
} from './lib/api-zod/src/privacy.ts';
import firebaseConfig from './firebase-applet-config.json';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { getOrCreateUser, isModeratorRole } from './src/db/users.ts';
import {
  answerGroundedQuestion,
  createErrataReport,
  createPartnerEventForUser,
  deactivateIrsMilestoneById,
  deactivateRejectCodeByCode,
  getAdminIrsMilestonesData,
  getAdminRejectCodesData,
  getAllPartnerEventsForAdmin,
  getAssistantStatusData,
  getCalendarData,
  getGuideBySlug,
  getHandoutsData,
  getImmigrationStatusesData,
  getLettersAndRejectsData,
  getModeratorDeskData,
  getMyPartnerEventsForUid,
  getSiteBootstrapData,
  getSiteFiguresData,
  getSitePagesData,
  getSiteSettingsObject,
  getSiteShellData,
  getTippedOccupationsData,
  getTrainingData,
  reviewPartnerEventById,
  updateHomeTasksOrder,
  updateSiteSettingsValues,
  upsertIrsMilestone,
  upsertRejectCode,
  voteGuideHelpful,
} from './src/db/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function sendServerError(res: Response, context: string, error: unknown) {
  console.error(`API error (${context}):`, error);
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'The service could not complete this request. Try again shortly.';
  res.status(500).json({ error: message, code: 'DB_ERROR' });
}

async function requireModerator(req: AuthRequest, res: Response) {
  if (!req.user) {
    res.status(401).json({
      error: 'Sign in with a verified moderator account to manage volunteer reference content.',
      code: 'UNAUTHORIZED',
    });
    return null;
  }
  const dbUser = await getOrCreateUser(
    req.user.uid,
    req.user.email ?? '',
    typeof req.user.name === 'string' ? req.user.name : null,
  );
  if (!isModeratorRole(dbUser.role)) {
    res.status(403).json({
      error: 'Verified moderator access is required to manage volunteer reference content.',
      code: 'MODERATOR_REQUIRED',
    });
    return null;
  }
  return dbUser;
}

// Health check
app.get('/api/healthz', (_req: Request, res: Response) => {
  res.json({ status: 'ok', database: 'cloud-sql-postgres' });
});
app.get('/api/livez', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});
app.get('/livez', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// Public Firebase Web Config for client auth
app.get('/api/auth/config', (_req: Request, res: Response) => {
  res.json({
    apiKey: firebaseConfig.apiKey,
    authDomain: firebaseConfig.authDomain,
    projectId: firebaseConfig.projectId,
    storageBucket: firebaseConfig.storageBucket,
    messagingSenderId: firebaseConfig.messagingSenderId,
    appId: firebaseConfig.appId,
  });
});

// Public reference payloads (PostgreSQL via Drizzle)
app.get('/api/site/shell', async (_req: Request, res: Response) => {
  try {
    const data = await getSiteShellData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/site/shell', error);
  }
});

app.get('/api/site/bootstrap', async (_req: Request, res: Response) => {
  try {
    const data = await getSiteBootstrapData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/site/bootstrap', error);
  }
});

app.get('/api/site/figures', async (_req: Request, res: Response) => {
  try {
    const data = await getSiteFiguresData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/site/figures', error);
  }
});

app.get('/api/site/letters-and-rejects', async (_req: Request, res: Response) => {
  try {
    const data = await getLettersAndRejectsData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/site/letters-and-rejects', error);
  }
});

app.get('/api/site/training', async (_req: Request, res: Response) => {
  try {
    const data = await getTrainingData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/site/training', error);
  }
});

app.get('/api/handouts', async (_req: Request, res: Response) => {
  try {
    const data = await getHandoutsData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/handouts', error);
  }
});

app.get('/api/immigration-statuses', async (_req: Request, res: Response) => {
  try {
    const data = await getImmigrationStatusesData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/immigration-statuses', error);
  }
});

app.get('/api/tipped-occupations', async (_req: Request, res: Response) => {
  try {
    const data = await getTippedOccupationsData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/tipped-occupations', error);
  }
});

app.get('/api/pages', async (_req: Request, res: Response) => {
  try {
    const data = await getSitePagesData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/pages', error);
  }
});

app.get('/api/calendar', async (_req: Request, res: Response) => {
  try {
    const data = await getCalendarData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/calendar', error);
  }
});

app.get('/api/guides/:slug', async (req: Request, res: Response) => {
  try {
    const slug = String(req.params.slug ?? '').trim();
    if (!slug || slug.length > 160) {
      res.status(400).json({ error: 'Invalid guide slug.', code: 'INVALID_GUIDE_SLUG' });
      return;
    }
    const guide = await getGuideBySlug(slug);
    if (!guide) {
      res.status(404).json({ error: 'Published guide not found.', code: 'GUIDE_NOT_FOUND' });
      return;
    }
    res.json({ guide });
  } catch (error) {
    sendServerError(res, 'GET /api/guides/:slug', error);
  }
});

app.post('/api/guides/:slug/helpful', async (req: Request, res: Response) => {
  try {
    const slug = String(req.params.slug ?? '').trim();
    const helpful = Boolean(req.body?.helpful);
    const result = await voteGuideHelpful(slug, helpful);
    if (!result) {
      res.status(404).json({ error: 'Published guide not found.', code: 'GUIDE_NOT_FOUND' });
      return;
    }
    res.json(result);
  } catch (error) {
    sendServerError(res, 'POST /api/guides/:slug/helpful', error);
  }
});

app.post('/api/errata/reports', async (req: Request, res: Response) => {
  try {
    const publication = String(req.body?.publication ?? '').trim();
    const page = String(req.body?.page ?? '').trim();
    const whatIsWrong = String(req.body?.whatIsWrong ?? '').trim();
    const primarySourceUrl =
      typeof req.body?.primarySourceUrl === 'string' ? req.body.primarySourceUrl.trim() : undefined;

    if (!publication || !whatIsWrong) {
      res.status(400).json({
        error: 'Publication name and description of the error are required.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    if (
      containsPersonalDetails(publication) ||
      containsPersonalDetails(page) ||
      containsPersonalDetails(whatIsWrong)
    ) {
      res.status(400).json({
        error: PERSONAL_DETAILS_BLOCKED_MESSAGE,
        code: 'PII_BLOCKED',
      });
      return;
    }

    const result = await createErrataReport({
      publication,
      page,
      whatIsWrong,
      primarySourceUrl,
    });
    res.status(201).json(result);
  } catch (error) {
    sendServerError(res, 'POST /api/errata/reports', error);
  }
});

// Grounded Assistant (PostgreSQL-backed with PII screening)
app.get('/api/assistant/status', async (_req: Request, res: Response) => {
  try {
    const status = await getAssistantStatusData();
    res.json(status);
  } catch (error) {
    sendServerError(res, 'GET /api/assistant/status', error);
  }
});

app.post('/api/assistant/ask', async (req: Request, res: Response) => {
  try {
    const question = String(req.body?.question ?? '').trim();
    const taxYear = typeof req.body?.taxYear === 'number' ? req.body.taxYear : undefined;
    if (!question) {
      res.status(400).json({ error: 'Enter a tax question first.', code: 'INVALID_INPUT' });
      return;
    }
    if (containsPersonalDetails(question)) {
      res.status(400).json({
        error: ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
        code: 'PII_BLOCKED',
      });
      return;
    }
    const result = await answerGroundedQuestion(question, taxYear);
    res.json(result);
  } catch (error) {
    sendServerError(res, 'POST /api/assistant/ask', error);
  }
});

app.post('/api/assistant/ask/stream', async (req: Request, res: Response) => {
  try {
    const question = String(req.body?.question ?? '').trim();
    const taxYear = typeof req.body?.taxYear === 'number' ? req.body.taxYear : undefined;
    if (!question) {
      res.status(400).json({ error: 'Enter a tax question first.', code: 'INVALID_INPUT' });
      return;
    }
    if (containsPersonalDetails(question)) {
      res.status(400).json({
        error: ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
        code: 'PII_BLOCKED',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    res.write(
      `event: stage\ndata: ${JSON.stringify({ stage: 'retrieving', providerId: 'cloud-sql-grounded' })}\n\n`,
    );
    const result = await answerGroundedQuestion(question, taxYear);
    res.write(`event: evidence\ndata: ${JSON.stringify({ evidence: result.evidence })}\n\n`);
    res.write(
      `event: stage\ndata: ${JSON.stringify({ stage: 'generating', providerId: 'cloud-sql-grounded' })}\n\n`,
    );
    if (result.answer) {
      res.write(`event: delta\ndata: ${JSON.stringify({ text: result.answer })}\n\n`);
    }
    res.write(`event: done\ndata: ${JSON.stringify(result)}\n\n`);
    res.end();
  } catch (error) {
    if (!res.headersSent) {
      sendServerError(res, 'POST /api/assistant/ask/stream', error);
    } else {
      res.write(
        `event: error\ndata: ${JSON.stringify({ error: 'Assistant request failed.', code: 'DB_ERROR' })}\n\n`,
      );
      res.end();
    }
  }
});

// Authenticated Partner & Moderator Routes (Firebase Auth + PostgreSQL users sync)
app.get('/api/partner-events/access', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      res.json({
        verifiedMember: false,
        role: null,
        organizationDomain: null,
        message: 'Sign in with Google to submit partner training events or access the moderator desk.',
      });
      return;
    }

    const dbUser = await getOrCreateUser(
      req.user.uid,
      req.user.email ?? '',
      typeof req.user.name === 'string' ? req.user.name : null,
    );
    const domain = dbUser.email.includes('@') ? dbUser.email.split('@')[1] : null;

    res.json({
      verifiedMember: true,
      role: dbUser.role as 'member' | 'moderator' | 'admin',
      organizationDomain: domain,
      message: isModeratorRole(dbUser.role)
        ? `Signed in as ${dbUser.email} (${dbUser.role}).`
        : `Signed in as ${dbUser.email}.`,
    });
  } catch (error) {
    sendServerError(res, 'GET /api/partner-events/access', error);
  }
});

app.get('/api/partner-events/mine', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : null,
    );
    const events = await getMyPartnerEventsForUid(req.user!.uid);
    res.json(events);
  } catch (error) {
    sendServerError(res, 'GET /api/partner-events/mine', error);
  }
});

app.post('/api/partner-events', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : null,
    );
    const {
      title,
      organizationName,
      description,
      startsAt,
      endsAt,
      timeZone,
      format,
      location,
      eventUrl,
      intendedRoleIds,
    } = req.body ?? {};

    if (!title || !organizationName || !startsAt || !endsAt || !eventUrl) {
      res.status(400).json({ error: 'Missing required event fields.', code: 'INVALID_INPUT' });
      return;
    }

    const created = await createPartnerEventForUser(dbUser.id, dbUser.email, {
      title: String(title),
      organizationName: String(organizationName),
      description: String(description ?? ''),
      startsAt: String(startsAt),
      endsAt: String(endsAt),
      timeZone: String(timeZone || 'America/New_York'),
      format:
        format === 'in_person' || format === 'hybrid' ? format : 'online',
      location: typeof location === 'string' ? location : null,
      eventUrl: String(eventUrl),
      intendedRoleIds: Array.isArray(intendedRoleIds) ? intendedRoleIds.map(String) : [],
    });
    res.status(201).json(created);
  } catch (error) {
    sendServerError(res, 'POST /api/partner-events', error);
  }
});

// Moderator / Admin APIs
app.get('/api/site/moderator', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const data = await getModeratorDeskData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/site/moderator', error);
  }
});

app.get('/api/site/settings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const settings = await getSiteSettingsObject();
    res.json(settings);
  } catch (error) {
    sendServerError(res, 'GET /api/site/settings', error);
  }
});

app.put('/api/site/settings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const updated = await updateSiteSettingsValues((req.body ?? {}) as Record<string, string>);
    res.json(updated);
  } catch (error) {
    sendServerError(res, 'PUT /api/site/settings', error);
  }
});

app.put('/api/admin/home-tasks/order', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const taskIds = Array.isArray(req.body?.taskIds) ? req.body.taskIds.map(String) : [];
    const data = await updateHomeTasksOrder(taskIds);
    res.json(data);
  } catch (error) {
    sendServerError(res, 'PUT /api/admin/home-tasks/order', error);
  }
});

app.get('/api/admin/partner-events', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const events = await getAllPartnerEventsForAdmin();
    res.json(events);
  } catch (error) {
    sendServerError(res, 'GET /api/admin/partner-events', error);
  }
});

app.post('/api/admin/partner-events/:id/review', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const id = String(req.params.id ?? '').trim();
    const decision = req.body?.decision === 'reject' ? 'reject' : 'approve';
    const reason = String(req.body?.reason ?? '');
    const updated = await reviewPartnerEventById(id, decision, reason);
    if (!updated) {
      res.status(404).json({ error: 'Partner event not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json(updated);
  } catch (error) {
    sendServerError(res, 'POST /api/admin/partner-events/:id/review', error);
  }
});

app.get('/api/admin/irs-calendar-milestones', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const data = await getAdminIrsMilestonesData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/admin/irs-calendar-milestones', error);
  }
});

app.post('/api/admin/irs-calendar-milestones', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const created = await upsertIrsMilestone(null, req.body);
    res.status(201).json(created);
  } catch (error) {
    sendServerError(res, 'POST /api/admin/irs-calendar-milestones', error);
  }
});

app.patch('/api/admin/irs-calendar-milestones/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const updated = await upsertIrsMilestone(String(req.params.id ?? ''), req.body);
    res.json(updated);
  } catch (error) {
    sendServerError(res, 'PATCH /api/admin/irs-calendar-milestones/:id', error);
  }
});

app.post('/api/admin/irs-calendar-milestones/:id/deactivate', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const updated = await deactivateIrsMilestoneById(String(req.params.id ?? ''));
    if (!updated) {
      res.status(404).json({ error: 'Milestone not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json(updated);
  } catch (error) {
    sendServerError(res, 'POST /api/admin/irs-calendar-milestones/:id/deactivate', error);
  }
});

app.get('/api/admin/reject-codes', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const data = await getAdminRejectCodesData();
    res.json(data);
  } catch (error) {
    sendServerError(res, 'GET /api/admin/reject-codes', error);
  }
});

app.post('/api/admin/reject-codes', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const created = await upsertRejectCode(req.body);
    res.status(201).json(created);
  } catch (error) {
    sendServerError(res, 'POST /api/admin/reject-codes', error);
  }
});

app.patch('/api/admin/reject-codes/:code', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const updated = await upsertRejectCode({
      ...req.body,
      code: String(req.params.code ?? req.body?.code ?? ''),
    });
    res.json(updated);
  } catch (error) {
    sendServerError(res, 'PATCH /api/admin/reject-codes/:code', error);
  }
});

app.post('/api/admin/reject-codes/:code/deactivate', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    const updated = await deactivateRejectCodeByCode(String(req.params.code ?? ''));
    if (!updated) {
      res.status(404).json({ error: 'Reject code not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json(updated);
  } catch (error) {
    sendServerError(res, 'POST /api/admin/reject-codes/:code/deactivate', error);
  }
});

app.post('/api/admin/source-checks/check-off', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireModerator(req, res))) return;
    res.json({ ok: true });
  } catch (error) {
    sendServerError(res, 'POST /api/admin/source-checks/check-off', error);
  }
});

// Unknown /api routes return clean 404 JSON
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.', code: 'NOT_FOUND' });
});

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const req = createRequire(import.meta.url);
    const viteEntry = req.resolve('vite', {
      paths: [path.resolve(__dirname, 'artifacts/tax-roundtable'), __dirname],
    });
    const { createServer: createViteServer } = await import(pathToFileURL(viteEntry).href);
    const vite = await createViteServer({
      configFile: path.resolve(__dirname, 'artifacts/tax-roundtable/vite.config.ts'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'artifacts/tax-roundtable/dist/public');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
