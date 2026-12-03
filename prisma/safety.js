import 'dotenv/config';

const allowedHosts = new Set(['localhost', '127.0.0.1']);
const allowedPorts = new Set(['', '5432', '55432']);
const allowedDatabases = new Set(['sk_governance_portfolio', 'sk_governance_portfolio_test']);
const allowedUser = 'portfolio';
const allowedPassword = 'portfolio_local_only';

export function assertLocalPortfolioDatabase(
  connectionString = process.env.DATABASE_URL,
  nodeEnv = process.env.NODE_ENV,
) {
  if (nodeEnv === 'production') {
    throw new Error('Portfolio database access is disabled when NODE_ENV=production.');
  }

  let database;
  try {
    database = new URL(connectionString ?? '');
  } catch {
    throw new Error('Portfolio database access requires a valid local PostgreSQL URL.');
  }

  const databaseName = decodeURIComponent(database.pathname.slice(1));
  const extraParameters = [...database.searchParams.entries()]
    .filter(([key, value]) => key !== 'schema' || value !== 'public');
  const valid = ['postgres:', 'postgresql:'].includes(database.protocol)
    && allowedHosts.has(database.hostname)
    && allowedPorts.has(database.port)
    && allowedDatabases.has(databaseName)
    && database.username === allowedUser
    && database.password === allowedPassword
    && database.hash === ''
    && extraParameters.length === 0
    && database.searchParams.getAll('schema').length <= 1;

  if (!valid) {
    throw new Error('Database access is restricted to loopback PostgreSQL using the portfolio_local_only credential and an approved portfolio database.');
  }
  return database;
}

export function assertDemoDatabase(connectionString = process.env.DATABASE_URL, nodeEnv = process.env.NODE_ENV) {
  const database = assertLocalPortfolioDatabase(connectionString, nodeEnv);
  if (database.pathname !== '/sk_governance_portfolio') {
    throw new Error('Seed and reset commands are restricted to the isolated sk_governance_portfolio demo database.');
  }
  return database;
}
