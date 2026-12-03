import { PrismaClient } from '@prisma/client';
import { assertDemoDatabase } from './safety.js';
import { seedSyntheticData } from './seed-data.js';

assertDemoDatabase();
const prisma = new PrismaClient();
try {
  await prisma.$transaction(async (tx) => {
    await tx.eventRegistration.deleteMany();
    await tx.assistanceApplication.deleteMany();
    await tx.assistanceProgram.deleteMany();
    await tx.event.deleteMany();
    await tx.youthProfile.deleteMany();
    await tx.user.deleteMany();
    await seedSyntheticData(tx);
  });
  console.log('Local synthetic portfolio data reset and reseeded.');
} finally {
  await prisma.$disconnect();
}
