import { assertLocalPortfolioDatabase } from '../../prisma/safety.js';

export function createSafePrismaClient(PrismaClient, env = process.env) {
  assertLocalPortfolioDatabase(env.DATABASE_URL, env.NODE_ENV);
  return new PrismaClient();
}
