import { PrismaClient } from '@prisma/client';
import { assertDemoDatabase } from './safety.js';
import { seedSyntheticData } from './seed-data.js';

assertDemoDatabase();
const prisma = new PrismaClient();
try {
  await seedSyntheticData(prisma);
  console.log('Synthetic portfolio demo data seeded.');
} finally {
  await prisma.$disconnect();
}
