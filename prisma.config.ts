import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { assertLocalPortfolioDatabase } from './prisma/safety.js';

const database = assertLocalPortfolioDatabase(process.env.DATABASE_URL, process.env.NODE_ENV);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node prisma/seed.js',
  },
  datasource: {
    url: database.toString(),
  },
});
