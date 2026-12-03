import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://portfolio:portfolio_local_only@localhost:55432/sk_governance_portfolio_test?schema=public';
process.env.JWT_SECRET ??= 'test-only-secret-never-used-outside-this-test-suite';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';

let createApp;
let passwordHash;
let db;
let app;
before(async () => {
  ({ createApp } = await import('./app.js'));
  passwordHash = await bcrypt.hash('correct-demo-password', 4);
});

beforeEach(() => {
  db = {
    $transaction: async (operations) => Promise.all(operations),
    user: { findUnique: async ({ where }) => where.email === 'admin@example.test'
      ? { id: 'user-admin', email: 'admin@example.test', displayName: 'Demo Admin', role: 'ADMIN', passwordHash }
      : where.email === 'youth@example.test'
        ? { id: 'user-youth', email: 'youth@example.test', displayName: 'Demo Youth', role: 'YOUTH', passwordHash }
        : null },
    youthProfile: { findMany: async () => [], count: async () => 0 },
    event: {
      create: async ({ data }) => ({ id: 'event-1', ...data }),
      findMany: async ({ where }) => { db.event.lastWhere = where; db.event.lastNow = where?.startsAt?.gte ?? where?.startsAt?.lt; return []; },
    },
    eventRegistration: { findFirst: async () => null, updateMany: async () => ({ count: 0 }) },
  };
  app = createApp(db);
});

test('health endpoint works without authentication or database access', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.deepEqual(response.body, { status: 'ok' });
});

test('login returns a short-lived signed token for a valid synthetic account', async () => {
  const response = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: 'correct-demo-password' }).expect(200);
  assert.equal(response.body.user.role, 'ADMIN');
  assert.equal(typeof response.body.token, 'string');
  assert.equal(response.body.expiresIn, '1h');
});

test('login rejects invalid credentials without disclosing which field failed', async () => {
  await request(app).post('/api/auth/login').send({ email: 'missing@example.test', password: 'wrong' }).expect(401, {
    error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect' },
  });
});

test('protected endpoints reject missing and malformed bearer tokens', async () => {
  await request(app).get('/api/youth').expect(401);
  await request(app).get('/api/youth').set('Authorization', 'Bearer invalid').expect(401);
});

test('server-side role enforcement denies youth access to the registry', async () => {
  const login = await request(app).post('/api/auth/login').send({ email: 'youth@example.test', password: 'correct-demo-password' });
  await request(app).get('/api/youth').set('Authorization', `Bearer ${login.body.token}`).expect(403);
});

test('invalid login payload returns a consistent validation error', async () => {
  const response = await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: '' }).expect(422);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(response.body.error.details));
});

test('malformed JSON returns a safe client error', async () => {
  const response = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json').expect(400);
  assert.deepEqual(response.body, { error: { code: 'INVALID_JSON', message: 'Request body must contain valid JSON' } });
});

test('event creation validates payload before writing', async () => {
  const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: 'correct-demo-password' });
  const response = await request(app).post('/api/events').set('Authorization', `Bearer ${login.body.token}`).send({ title: 'x', capacity: -1 }).expect(422);
  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
});

test('youth pagination bounds page size and returns page metadata', async () => {
  let findArgs;
  db.youthProfile.findMany = async (args) => { findArgs = args; return [{ id: 'synthetic-1' }]; };
  db.youthProfile.count = async () => 51;
  const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: 'correct-demo-password' });
  const response = await request(app).get('/api/youth?page=2&pageSize=25&search=Sample').set('Authorization', `Bearer ${login.body.token}`).expect(200);
  assert.equal(findArgs.skip, 25);
  assert.equal(findArgs.take, 25);
  assert.equal(response.body.pagination.totalPages, 3);
  assert.equal(response.body.pagination.total, 51);
});

test('invalid pagination is rejected instead of silently truncated', async () => {
  const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: 'correct-demo-password' });
  await request(app).get('/api/youth?pageSize=1000').set('Authorization', `Bearer ${login.body.token}`).expect(422);
});

test('youth registration history omits ticket hashes and other users’ records', async () => {
  db.youthProfile.findUnique = async () => ({ id: 'youth-profile-1' });
  let query;
  db.eventRegistration.findMany = async (args) => { query = args; return [{ id: 'registration-1', event: { id: 'event-1' } }]; };
  const login = await request(app).post('/api/auth/login').send({ email: 'youth@example.test', password: 'correct-demo-password' });
  const response = await request(app).get('/api/me/registrations').set('Authorization', `Bearer ${login.body.token}`).expect(200);
  assert.deepEqual(query.where, { youthId: 'youth-profile-1' });
  assert.equal(Object.hasOwn(response.body.data[0], 'ticketHash'), false);
});

test('unknown API paths use the common error envelope', async () => {
  const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: 'correct-demo-password' });
  const response = await request(app).get('/api/no-such-route').set('Authorization', `Bearer ${login.body.token}`).expect(404);
  assert.equal(response.body.error.code, 'ROUTE_NOT_FOUND');
});

test('rate-limit responses use the documented nested JSON envelope', async () => {
  let response;
  for (let i = 0; i < 11; i++) {
    response = await request(app).post('/api/auth/login').send({ email: `missing-${i}@example.test`, password: 'bad' });
  }
  assert.equal(response.status, 429);
  assert.deepEqual(response.body, { error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Try again shortly.' } });
});

test('event listing separates upcoming and past events with documented query filters', async () => {
  const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: 'correct-demo-password' });
  await request(app).get('/api/events').set('Authorization', `Bearer ${login.body.token}`).expect(200);
  assert.deepEqual(db.event.lastWhere, { startsAt: { gte: db.event.lastNow } });
  await request(app).get('/api/events?status=past').set('Authorization', `Bearer ${login.body.token}`).expect(200);
  assert.deepEqual(db.event.lastWhere, { startsAt: { lt: db.event.lastNow } });
  await request(app).get('/api/events?status=all').set('Authorization', `Bearer ${login.body.token}`).expect(200);
  assert.deepEqual(db.event.lastWhere, {});
});

test('youth can reissue their own unscanned ticket and receive a replacement QR', async () => {
  db.youthProfile.findUnique = async () => ({ id: 'youth-profile-1' });
  db.eventRegistration.findFirst = async ({ where }) => {
    assert.equal(where.youthId, 'youth-profile-1');
    assert.equal(where.eventId, 'event-1');
    return { id: 'registration-1', ticketHash: 'old-hash', checkedInAt: null };
  };
  db.eventRegistration.updateMany = async ({ where, data }) => {
    assert.equal(where.youthId, 'youth-profile-1');
    assert.equal(where.ticketHash, 'old-hash');
    assert.equal(where.checkedInAt, null);
    db.eventRegistration.replacementHash = data.ticketHash;
    return { count: 1 };
  };
  const login = await request(app).post('/api/auth/login').send({ email: 'youth@example.test', password: 'correct-demo-password' });
  const response = await request(app).post('/api/events/event-1/registrations/registration-1/ticket/reissue').set('Authorization', `Bearer ${login.body.token}`).expect(200);
  assert.equal(response.body.data.id, 'registration-1');
  assert.notEqual(response.body.data.ticketToken, 'old-hash');
  assert.match(response.body.data.qrDataUrl, /^data:image\/png;base64,/);
  assert.equal(typeof db.eventRegistration.replacementHash, 'string');
});

test('youth cannot reissue another account’s ticket or reissue after check-in', async () => {
  db.youthProfile.findUnique = async () => ({ id: 'youth-profile-1' });
  const login = await request(app).post('/api/auth/login').send({ email: 'youth@example.test', password: 'correct-demo-password' });
  await request(app).post('/api/events/event-1/registrations/other-registration/ticket/reissue').set('Authorization', `Bearer ${login.body.token}`).expect(404);
  db.eventRegistration.findFirst = async () => ({ id: 'registration-1', ticketHash: 'old-hash', checkedInAt: new Date() });
  const response = await request(app).post('/api/events/event-1/registrations/registration-1/ticket/reissue').set('Authorization', `Bearer ${login.body.token}`).expect(409);
  assert.equal(response.body.error.code, 'ATTENDANCE_RECORDED');
});

test('unexpected storage errors return a generic response without leaking internals', async () => {
  db.user.findUnique = async ({ where }) => where.email === 'admin@example.test'
    ? { id: 'user-admin', email: 'admin@example.test', displayName: 'Demo Admin', role: 'ADMIN', passwordHash }
    : null;
  const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: 'correct-demo-password' });
  db.user.findUnique = async () => { throw new Error('synthetic internal storage diagnostic'); };
  const response = await request(app).get('/api/me').set('Authorization', `Bearer ${login.body.token}`).expect(500);
  assert.deepEqual(response.body, { error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } });
});
