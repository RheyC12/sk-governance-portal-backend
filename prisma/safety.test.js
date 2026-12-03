import test from 'node:test';
import assert from 'node:assert/strict';
import { assertLocalPortfolioDatabase } from './safety.js';

const previous = { NODE_ENV: process.env.NODE_ENV, DATABASE_URL: process.env.DATABASE_URL };
test.after(() => {
  for (const key of Object.keys(previous)) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
});

test('demo seed guard accepts only the named loopback portfolio database', () => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://portfolio:local-only@127.0.0.1:55432/sk_governance_portfolio?schema=public';
  assert.equal(assertLocalPortfolioDatabase().hostname, '127.0.0.1');
});

test('demo seed guard rejects non-loopback hosts and other database names', () => {
  process.env.NODE_ENV = 'development';
  process.env.DATABASE_URL = 'postgresql://portfolio:local-only@db.example.test/sk_governance_portfolio?schema=public';
  assert.throws(assertLocalPortfolioDatabase, /loopback PostgreSQL/);
  process.env.DATABASE_URL = 'postgresql://portfolio:local-only@localhost/other_database?schema=public';
  assert.throws(assertLocalPortfolioDatabase, /loopback PostgreSQL/);
});

test('demo seed guard rejects production mode even when the URL looks local', () => {
  process.env.NODE_ENV = 'production';
  process.env.DATABASE_URL = 'postgresql://portfolio:local-only@localhost/sk_governance_portfolio?schema=public';
  assert.throws(assertLocalPortfolioDatabase, /disabled when NODE_ENV=production/);
});
