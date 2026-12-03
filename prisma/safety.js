import 'dotenv/config';

export function assertLocalPortfolioDatabase() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is disabled when NODE_ENV=production.');
  const database = new URL(process.env.DATABASE_URL ?? '');
  if (!['localhost', '127.0.0.1'].includes(database.hostname)
    || database.pathname !== '/sk_governance_portfolio'
    || database.username !== 'portfolio') {
    throw new Error('Demo seed/reset requires loopback PostgreSQL, user portfolio, and database sk_governance_portfolio.');
  }
  return database;
}
