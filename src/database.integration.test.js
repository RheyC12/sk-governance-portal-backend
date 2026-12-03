import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://portfolio:portfolio_local_only@127.0.0.1:55432/sk_governance_portfolio_test?schema=public';
process.env.JWT_SECRET ??= 'test-only-secret-never-used-outside-this-test-suite';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';

const enabled = process.env.RUN_DB_INTEGRATION === '1';
test('PostgreSQL integration: concurrency, uniqueness, QR replay, waitlist, and rollback', { skip: !enabled }, async () => {
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname), 'integration DB must be local');
  assert.equal(url.pathname.replace(/^\//, ''), 'sk_governance_portfolio_test', 'integration DB name must be explicitly isolated');
  const [{ PrismaClient }, { createApp }] = await Promise.all([import('@prisma/client'), import('./app.js')]);
  const prisma = new PrismaClient();
  const app = createApp(prisma);
  const tag = crypto.randomUUID();
  const accounts = [
    { email: `admin-${tag}@example.test`, name: 'Admin Demo', role: 'ADMIN' },
    { email: `youth-a-${tag}@example.test`, name: 'Youth Alpha', role: 'YOUTH' },
    { email: `youth-b-${tag}@example.test`, name: 'Youth Beta', role: 'YOUTH' },
    { email: `youth-c-${tag}@example.test`, name: 'Youth Gamma', role: 'YOUTH' },
  ];
  const passwordHash = await bcrypt.hash('integration-demo-password', 4);
  const createdUserIds = [];
  const createdProfileIds = [];
  const createdEventIds = [];
  const createdProgramIds = [];
  try {
    const users = [];
    for (const account of accounts) {
      users.push(await prisma.user.create({ data: { email: account.email, displayName: account.name, role: account.role, passwordHash } }));
    }
    createdUserIds.push(...users.map((x) => x.id));
    const profiles = [];
    for (let i = 1; i < users.length; i++) {
      profiles.push(await prisma.youthProfile.create({ data: { userId: users[i].id, reference: `TEST-${tag}-${i}`, firstName: `Youth${i}`, lastName: 'Synthetic', age: 19 + i, barangay: 'Test Sample' } }));
    }
    createdProfileIds.push(...profiles.map((x) => x.id));
    const adminLogin = await request(app).post('/api/auth/login').send({ email: accounts[0].email, password: 'integration-demo-password' }).expect(200);
    const youthLogins = await Promise.all(accounts.slice(1).map((x) => request(app).post('/api/auth/login').send({ email: x.email, password: 'integration-demo-password' }).expect(200)));
    const admin = `Bearer ${adminLogin.body.token}`;

    const event = await prisma.event.create({ data: { title: `Capacity Test ${tag}`, description: 'Synthetic integration fixture', startsAt: new Date(Date.now() + 86400000), capacity: 1 } });
    createdEventIds.push(event.id);
    const attempts = await Promise.all(profiles.slice(0, 2).map((_, i) => request(app).post(`/api/events/${event.id}/registrations`).set('Authorization', `Bearer ${youthLogins[i].body.token}`).send({})));
    assert.deepEqual(attempts.map((x) => x.status).sort(), [201, 409], 'concurrent requests must not exceed event capacity');
    const winner = attempts.find((x) => x.status === 201);
    const winnerUser = profiles[0].id === (await prisma.eventRegistration.findFirst({ where: { eventId: event.id } }))?.youthId ? 0 : 1;
    await request(app).post(`/api/events/${event.id}/registrations`).set('Authorization', `Bearer ${youthLogins[winnerUser].body.token}`).expect(409);
    const scan = { ticketToken: winner.body.data.ticketToken };
    await request(app).post(`/api/events/${event.id}/attendance`).set('Authorization', admin).send(scan).expect(200);
    await request(app).post(`/api/events/${event.id}/attendance`).set('Authorization', admin).send(scan).expect(409);
    await request(app).post(`/api/events/${event.id}/attendance`).set('Authorization', admin).send({ ticketToken: crypto.randomBytes(32).toString('base64url') }).expect(404);

    const duplicateEvent = await prisma.event.create({ data: { title: `Duplicate Test ${tag}`, description: 'Synthetic integration fixture', startsAt: new Date(Date.now() + 2 * 86400000), capacity: 3 } });
    createdEventIds.push(duplicateEvent.id);
    await request(app).post(`/api/events/${duplicateEvent.id}/registrations`).set('Authorization', `Bearer ${youthLogins[0].body.token}`).send({}).expect(201);
    await request(app).post(`/api/events/${duplicateEvent.id}/registrations`).set('Authorization', `Bearer ${youthLogins[0].body.token}`).send({}).expect(409);

    const program = await prisma.assistanceProgram.create({ data: { name: `Waitlist Test ${tag}`, capacity: 2 } });
    createdProgramIds.push(program.id);
    const applications = [];
    for (let i = 0; i < profiles.length; i++) {
      applications.push(await request(app).post(`/api/assistance/programs/${program.id}/applications`).set('Authorization', `Bearer ${youthLogins[i].body.token}`).send({ statement: 'This is a synthetic application statement.' }).expect(201));
    }
    assert.deepEqual(applications.map((x) => x.body.data.status), ['PENDING', 'PENDING', 'WAITLISTED']);
    await request(app).post(`/api/assistance/programs/${program.id}/applications`).set('Authorization', `Bearer ${youthLogins[0].body.token}`).send({ statement: 'Duplicate synthetic application.' }).expect(409);
    await request(app).patch(`/api/assistance/applications/${applications[0].body.data.id}/review`).set('Authorization', admin).send({ decision: 'REJECTED', reviewerNote: 'Synthetic review.' }).expect(200);
    const promoted = await prisma.assistanceApplication.findUnique({ where: { id: applications[2].body.data.id } });
    assert.equal(promoted.status, 'PENDING');
    assert.equal((await prisma.assistanceProgram.findUnique({ where: { id: program.id } })).usedSlots, 2);
    await request(app).patch(`/api/assistance/applications/${applications[2].body.data.id}/review`).set('Authorization', admin).send({ decision: 'APPROVED' }).expect(200);

    const before = await prisma.assistanceApplication.count({ where: { programId: program.id } });
    await assert.rejects(prisma.$transaction(async (tx) => {
      await tx.assistanceApplication.create({ data: { programId: program.id, youthId: profiles[0].id, statement: 'Rollback fixture statement', status: 'REJECTED' } });
      throw new Error('intentional rollback probe');
    }));
    assert.equal(await prisma.assistanceApplication.count({ where: { programId: program.id } }), before, 'failed transaction must not persist writes');
  } finally {
    await prisma.assistanceApplication.deleteMany({ where: { youthId: { in: createdProfileIds } } });
    await prisma.eventRegistration.deleteMany({ where: { youthId: { in: createdProfileIds } } });
    await prisma.assistanceProgram.deleteMany({ where: { id: { in: createdProgramIds } } });
    await prisma.event.deleteMany({ where: { id: { in: createdEventIds } } });
    await prisma.youthProfile.deleteMany({ where: { id: { in: createdProfileIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.$disconnect();
  }
});
