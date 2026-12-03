import { assertDemoDatabase, assertLocalPortfolioDatabase } from '../prisma/safety.js';

const demoOnly = ['seed', 'reset'].includes(process.argv[2]);
const assertDatabase = demoOnly ? assertDemoDatabase : assertLocalPortfolioDatabase;
assertDatabase(process.env.DATABASE_URL, process.env.NODE_ENV);
