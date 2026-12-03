import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import { z } from 'zod';
import { config } from './config.js';
import { authenticate, allowRoles } from './middleware/auth.js';
import { HttpError, errorHandler } from './lib/errors.js';

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});
const idSchema = z.string().min(1).max(40);
const toTicketHash = (token) => crypto.createHash('sha256').update(token).digest('hex');

export function createApp(prisma) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGIN }));
  app.use(express.json({ limit: '32kb' }));
  app.use('/api/auth/login', rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Try again shortly.' } }),
  }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(128) }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    const token = jwt.sign({ role: user.role }, config.JWT_SECRET, { subject: user.id, expiresIn: config.JWT_EXPIRES_IN, algorithm: 'HS256' });
    return res.json({ token, expiresIn: config.JWT_EXPIRES_IN, user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role } });
  });

  app.use('/api', authenticate);

  app.get('/api/me', async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { id: true, email: true, displayName: true, role: true, youth: { select: { id: true, reference: true } } } });
    if (!user) throw new HttpError(401, 'INVALID_SESSION', 'The account is no longer available');
    res.json({ data: user });
  });

  app.get('/api/youth', allowRoles('ADMIN', 'STAFF'), async (req, res) => {
    const { page, pageSize, search } = paginationSchema.parse(req.query);
    const where = search ? { OR: ['firstName', 'lastName', 'reference', 'barangay'].map((field) => ({ [field]: { contains: search, mode: 'insensitive' } })) } : {};
    const [data, total] = await prisma.$transaction([
      prisma.youthProfile.findMany({ where, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
      prisma.youthProfile.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  });

  app.get('/api/events', async (req, res) => {
    const { status } = z.object({ status: z.enum(['upcoming', 'past', 'all']).default('upcoming') }).parse(req.query);
    const now = new Date();
    const where = status === 'all' ? {} : { startsAt: status === 'upcoming' ? { gte: now } : { lt: now } };
    const events = await prisma.event.findMany({ where, orderBy: { startsAt: status === 'past' ? 'desc' : 'asc' }, include: { _count: { select: { registrations: true } } } });
    res.json({ data: events.map(({ _count, ...event }) => ({ ...event, registered: _count.registrations })) });
  });

  app.get('/api/me/registrations', allowRoles('YOUTH'), async (req, res) => {
    const youth = await prisma.youthProfile.findUnique({ where: { userId: req.user.id }, select: { id: true } });
    if (!youth) throw new HttpError(403, 'YOUTH_PROFILE_REQUIRED', 'This account is not linked to a youth profile');
    const registrations = await prisma.eventRegistration.findMany({
      where: { youthId: youth.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true, checkedInAt: true, event: { select: { id: true, title: true, startsAt: true } } },
    });
    res.json({ data: registrations });
  });

  app.post('/api/events', allowRoles('ADMIN', 'STAFF'), async (req, res) => {
    const input = z.object({ title: z.string().trim().min(3).max(120), description: z.string().trim().min(1).max(1000), startsAt: z.coerce.date(), capacity: z.number().int().min(1).max(10000) }).parse(req.body);
    res.status(201).json({ data: await prisma.event.create({ data: input }) });
  });

  app.post('/api/events/:eventId/registrations', allowRoles('YOUTH'), async (req, res) => {
    const eventId = idSchema.parse(req.params.eventId);
    const profile = await prisma.youthProfile.findUnique({ where: { userId: req.user.id } });
    if (!profile) throw new HttpError(403, 'YOUTH_PROFILE_REQUIRED', 'This account is not linked to a youth profile');
    const ticketToken = crypto.randomBytes(32).toString('base64url');
    const registration = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;
      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) throw new HttpError(404, 'EVENT_NOT_FOUND', 'Event was not found');
      if (event.startsAt <= new Date()) throw new HttpError(409, 'EVENT_CLOSED', 'Registration is closed for this event');
      const count = await tx.eventRegistration.count({ where: { eventId } });
      if (count >= event.capacity) throw new HttpError(409, 'EVENT_FULL', 'This event has reached capacity');
      return tx.eventRegistration.create({ data: { eventId, youthId: profile.id, ticketHash: toTicketHash(ticketToken) } });
    });
    res.status(201).json({ data: { id: registration.id, eventId, ticketToken, qrDataUrl: await QRCode.toDataURL(ticketToken) } });
  });

  app.post('/api/events/:eventId/attendance', allowRoles('ADMIN', 'STAFF'), async (req, res) => {
    const { ticketToken } = z.object({ ticketToken: z.string().min(32).max(128) }).parse(req.body);
    const updated = await prisma.eventRegistration.updateMany({ where: { eventId: idSchema.parse(req.params.eventId), ticketHash: toTicketHash(ticketToken), checkedInAt: null }, data: { checkedInAt: new Date() } });
    if (updated.count === 0) {
      const existing = await prisma.eventRegistration.findFirst({ where: { eventId: req.params.eventId, ticketHash: toTicketHash(ticketToken) }, select: { id: true } });
      throw new HttpError(existing ? 409 : 404, existing ? 'TICKET_ALREADY_USED' : 'TICKET_NOT_FOUND', existing ? 'This ticket has already been scanned' : 'Ticket is invalid for this event');
    }
    res.json({ data: { checkedIn: true } });
  });

  app.post('/api/events/:eventId/registrations/:registrationId/ticket/reissue', allowRoles('YOUTH'), async (req, res) => {
    const eventId = idSchema.parse(req.params.eventId);
    const registrationId = idSchema.parse(req.params.registrationId);
    const youth = await prisma.youthProfile.findUnique({ where: { userId: req.user.id }, select: { id: true } });
    if (!youth) throw new HttpError(403, 'YOUTH_PROFILE_REQUIRED', 'This account is not linked to a youth profile');
    const registration = await prisma.eventRegistration.findFirst({ where: { id: registrationId, eventId, youthId: youth.id } });
    if (!registration) throw new HttpError(404, 'REGISTRATION_NOT_FOUND', 'Registration was not found');
    if (registration.checkedInAt) throw new HttpError(409, 'ATTENDANCE_RECORDED', 'A ticket cannot be reissued after attendance is recorded');

    const ticketToken = crypto.randomBytes(32).toString('base64url');
    const updated = await prisma.eventRegistration.updateMany({
      where: { id: registrationId, eventId, youthId: youth.id, ticketHash: registration.ticketHash, checkedInAt: null },
      data: { ticketHash: toTicketHash(ticketToken) },
    });
    if (updated.count === 0) {
      throw new HttpError(409, 'TICKET_REISSUE_CONFLICT', 'The ticket changed or attendance was recorded; refresh the registration and try again');
    }
    res.json({ data: { id: registrationId, eventId, ticketToken, qrDataUrl: await QRCode.toDataURL(ticketToken) } });
  });

  app.get('/api/assistance/programs', async (_req, res) => res.json({ data: await prisma.assistanceProgram.findMany({ where: { open: true }, orderBy: { name: 'asc' } }) }));

  app.post('/api/assistance/programs/:programId/applications', allowRoles('YOUTH'), async (req, res) => {
    const programId = idSchema.parse(req.params.programId);
    const { statement } = z.object({ statement: z.string().trim().min(20).max(2000) }).parse(req.body);
    const youth = await prisma.youthProfile.findUnique({ where: { userId: req.user.id } });
    if (!youth) throw new HttpError(403, 'YOUTH_PROFILE_REQUIRED', 'This account is not linked to a youth profile');
    const created = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "AssistanceProgram" WHERE id = ${programId} FOR UPDATE`;
      const program = await tx.assistanceProgram.findUnique({ where: { id: programId } });
      if (!program?.open) throw new HttpError(404, 'PROGRAM_NOT_FOUND', 'Open assistance program was not found');
      const status = program.usedSlots < program.capacity ? 'PENDING' : 'WAITLISTED';
      if (status === 'PENDING') await tx.assistanceProgram.update({ where: { id: programId }, data: { usedSlots: { increment: 1 } } });
      return tx.assistanceApplication.create({ data: { programId, youthId: youth.id, statement, status } });
    });
    res.status(201).json({ data: created });
  });

  app.get('/api/assistance/applications', async (req, res) => {
    const allowed = ['ADMIN', 'STAFF'].includes(req.user.role);
    const where = allowed ? {} : { youth: { userId: req.user.id } };
    res.json({ data: await prisma.assistanceApplication.findMany({ where, orderBy: { createdAt: 'asc' }, include: { program: true, youth: { select: { reference: true, firstName: true, lastName: true } } } }) });
  });

  app.patch('/api/assistance/applications/:applicationId/review', allowRoles('ADMIN', 'STAFF'), async (req, res) => {
    const applicationId = idSchema.parse(req.params.applicationId);
    const { decision, reviewerNote } = z.object({ decision: z.enum(['APPROVED', 'REJECTED']), reviewerNote: z.string().trim().max(500).optional() }).parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const initial = await tx.assistanceApplication.findUnique({ where: { id: applicationId } });
      if (!initial) throw new HttpError(404, 'APPLICATION_NOT_FOUND', 'Application was not found');
      await tx.$queryRaw`SELECT id FROM "AssistanceProgram" WHERE id = ${initial.programId} FOR UPDATE`;
      const application = await tx.assistanceApplication.findUnique({ where: { id: applicationId } });
      if (application.status !== 'PENDING') throw new HttpError(409, 'APPLICATION_NOT_PENDING', 'Only pending applications can be reviewed');
      const updated = await tx.assistanceApplication.update({ where: { id: applicationId }, data: { status: decision, reviewerNote: reviewerNote ?? null, reviewedAt: new Date() } });
      if (decision === 'REJECTED') {
        await tx.assistanceProgram.update({ where: { id: application.programId }, data: { usedSlots: { decrement: 1 } } });
        const next = await tx.assistanceApplication.findFirst({ where: { programId: application.programId, status: 'WAITLISTED' }, orderBy: { createdAt: 'asc' } });
        if (next) {
          await tx.assistanceApplication.update({ where: { id: next.id }, data: { status: 'PENDING' } });
          await tx.assistanceProgram.update({ where: { id: application.programId }, data: { usedSlots: { increment: 1 } } });
        }
      }
      return updated;
    });
    res.json({ data: result });
  });

  app.get('/api/dashboard', allowRoles('ADMIN', 'STAFF'), async (_req, res) => {
    const [youthCount, eventCount, registrationCount, assistanceCounts] = await Promise.all([
      prisma.youthProfile.count(), prisma.event.count(), prisma.eventRegistration.count(),
      prisma.assistanceApplication.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const events = await prisma.event.findMany({ orderBy: { startsAt: 'desc' }, take: 5, include: { _count: { select: { registrations: true } } } });
    res.json({ data: { youthCount, eventCount, registrationCount, applicationsByStatus: Object.fromEntries(assistanceCounts.map((x) => [x.status, x._count._all])), recentEvents: events.map(({ _count, ...event }) => ({ ...event, registrations: _count.registrations })) } });
  });

  app.use((_req, _res, next) => next(new HttpError(404, 'ROUTE_NOT_FOUND', 'API route was not found')));
  app.use(errorHandler);
  return app;
}
