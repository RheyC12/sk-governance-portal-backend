import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertDemoDatabase, assertLocalPortfolioDatabase } from './safety.js';
import { createSafePrismaClient } from '../src/db/safe-client.js';

const safeLocalUrl = 'postgresql://portfolio:portfolio_local_only@127.0.0.1:55432/sk_governance_portfolio?schema=public';
const safeCiUrl = 'postgresql://portfolio:portfolio_local_only@localhost:5432/sk_governance_portfolio_test?schema=public';

test('portfolio DB guard accepts only the approved local dev and CI configurations', () => {
  assert.equal(assertLocalPortfolioDatabase(safeLocalUrl, 'development').hostname, '127.0.0.1');
  assert.equal(assertLocalPortfolioDatabase(safeCiUrl, 'test').hostname, 'localhost');
});

test('portfolio DB guard rejects remote hosts before a database client is constructed', () => {
  let constructed = false;
  class FakePrismaClient {
    constructor() { constructed = true; }
  }
  assert.throws(
    () => createSafePrismaClient(FakePrismaClient, {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://portfolio:portfolio_local_only@db.example.test:5432/sk_governance_portfolio_test',
    }),
    /restricted to loopback PostgreSQL/,
  );
  assert.equal(constructed, false);
});

test('portfolio DB guard rejects unapproved databases, users, credentials, ports, and URL parameters', () => {
  const unapproved = [
    'postgresql://portfolio:portfolio_local_only@localhost/sk-starosaii',
    'postgresql://other:portfolio_local_only@localhost/sk_governance_portfolio',
    'postgresql://portfolio:wrong-password@localhost/sk_governance_portfolio',
    'postgresql://portfolio:portfolio_local_only@localhost:5433/sk_governance_portfolio',
    'postgresql://portfolio:portfolio_local_only@localhost/sk_governance_portfolio?sslmode=require',
  ];
  for (const url of unapproved) {
    assert.throws(() => assertLocalPortfolioDatabase(url, 'development'), /restricted to loopback PostgreSQL/);
  }
});

test('portfolio DB guard rejects malformed URLs and production mode', () => {
  assert.throws(() => assertLocalPortfolioDatabase('not-a-url', 'development'), /valid local PostgreSQL URL/);
  assert.throws(() => assertLocalPortfolioDatabase(safeLocalUrl, 'production'), /disabled when NODE_ENV=production/);
});

test('seed and reset guards reject the integration database without constructing a client', () => {
  let constructed = false;
  class FakePrismaClient {
    constructor() { constructed = true; }
  }
  const integrationUrl = 'postgresql://portfolio:portfolio_local_only@localhost:5432/sk_governance_portfolio_test?schema=public';
  assert.throws(() => assertDemoDatabase(integrationUrl, 'test'), /restricted to the isolated .* demo database/);
  assert.throws(
    () => createSafePrismaClient(FakePrismaClient, { NODE_ENV: 'test', DATABASE_URL: 'postgresql://portfolio:portfolio_local_only@localhost:5432/other_db' }),
    /restricted to loopback PostgreSQL/,
  );
  assert.equal(constructed, false);
});

test('direct Prisma migration CLI rejects a remote database before contacting it', () => {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const cliPath = path.join(projectRoot, 'node_modules', 'prisma', 'build', 'index.js');
  const result = spawnSync(process.execPath, [cliPath, 'migrate', 'status'], {
    cwd: projectRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://portfolio:portfolio_local_only@database.example.test:5432/sk_governance_portfolio_test',
    },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /restricted to loopback PostgreSQL/);
  assert.doesNotMatch(result.stderr, /Can't reach database server|connection refused/i);
});
