import { prismaAdapter } from '../src/core/db.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { seedReferenceData } from '../src/core/seed.js';

const prisma = new PrismaClient({ adapter: prismaAdapter(process.env.DATABASE_URL!) });
const business = await seedReferenceData(prisma, process.env.DEFAULT_BUSINESS_SLUG ?? 'call-to-fix');
console.log(`Reference data ready for business "${business.name}" (${business.slug}).`);
await prisma.$disconnect();
