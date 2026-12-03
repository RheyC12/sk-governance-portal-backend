import 'dotenv/config';
import { z } from 'zod';
import { assertLocalPortfolioDatabase } from '../prisma/safety.js';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url().refine((value) => value.startsWith('postgresql://') || value.startsWith('postgres://'), 'DATABASE_URL must use PostgreSQL'),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('1h'),
  CORS_ORIGIN: z.string().url().default('http://localhost:5173'),
});

export const config = envSchema.parse(process.env);
assertLocalPortfolioDatabase(config.DATABASE_URL, config.NODE_ENV);
