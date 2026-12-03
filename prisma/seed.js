import { PrismaClient } from '@prisma/client';
import { assertLocalPortfolioDatabase } from './safety.js';
import { seedSyntheticData } from './seed-data.js';

assertLocalPortfolioDatabase();
const prisma = new PrismaClient();
try {
  await seedSyntheticData(prisma);
  console.log('Synthetic portfolio demo data seeded.');
} finally {
  await prisma.$disconnect();
}
