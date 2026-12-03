import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const database = new URL(process.env.DATABASE_URL ?? '');
if (!['localhost', '127.0.0.1'].includes(database.hostname) || database.pathname !== '/sk_governance_portfolio') {
  throw new Error('Seed is restricted to a local database named sk_governance_portfolio.');
}

const prisma = new PrismaClient();
const passwordHash = await bcrypt.hash('Demo-Only-Change-Me-2026!', 12);
const accounts = [
  { email: 'admin@example.test', displayName: 'Demo Administrator', role: 'ADMIN' },
  { email: 'staff@example.test', displayName: 'Demo Staff', role: 'STAFF' },
  { email: 'youth.one@example.test', displayName: 'Alex Demo', role: 'YOUTH', reference: 'YTH-DEMO-001', firstName: 'Alex', lastName: 'Demo', age: 19, barangay: 'North Sample' },
  { email: 'youth.two@example.test', displayName: 'Jordan Example', role: 'YOUTH', reference: 'YTH-DEMO-002', firstName: 'Jordan', lastName: 'Example', age: 22, barangay: 'Central Sample' },
  { email: 'youth.three@example.test', displayName: 'Taylor Fiction', role: 'YOUTH', reference: 'YTH-DEMO-003', firstName: 'Taylor', lastName: 'Fiction', age: 18, barangay: 'South Sample' },
  { email: 'youth.four@example.test', displayName: 'Riley Sample', role: 'YOUTH', reference: 'YTH-DEMO-004', firstName: 'Riley', lastName: 'Sample', age: 24, barangay: 'East Sample' },
];

try {
  for (const account of accounts) {
    const { reference, firstName, lastName, age, barangay, ...userData } = account;
    const user = await prisma.user.upsert({ where: { email: account.email }, update: { ...userData, passwordHash }, create: { ...userData, passwordHash } });
    if (reference) await prisma.youthProfile.upsert({ where: { reference }, update: { userId: user.id, firstName, lastName, age, barangay }, create: { userId: user.id, reference, firstName, lastName, age, barangay } });
  }
  if (await prisma.event.count() === 0) {
    await prisma.event.createMany({ data: [
      { title: 'Community Coding Workshop', description: 'A fictional beginner workshop for the demo.', startsAt: new Date(Date.now() + 7 * 86400000), capacity: 3 },
      { title: 'Youth Leadership Lab', description: 'A fictional leadership session for the demo.', startsAt: new Date(Date.now() + 14 * 86400000), capacity: 12 },
    ] });
  }
  await prisma.assistanceProgram.upsert({ where: { id: 'demo-education-grant' }, update: { name: 'Demo Education Grant', capacity: 2, open: true }, create: { id: 'demo-education-grant', name: 'Demo Education Grant', capacity: 2 } });
  console.log('Synthetic portfolio seed applied. Demo password: Demo-Only-Change-Me-2026!');
} finally {
  await prisma.$disconnect();
}
