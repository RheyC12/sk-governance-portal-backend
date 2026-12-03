import { PrismaClient } from '@prisma/client';
import { createSafePrismaClient } from './db/safe-client.js';

export const prisma = createSafePrismaClient(PrismaClient);
