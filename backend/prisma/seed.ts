import bcrypt from 'bcrypt';
import { loadEnv, NODE_ENV_VALUES } from '../src/config/env.js';
import { createPrismaClient } from '../src/config/prisma.js';
import {
  createPrismaAdminSeedRepository,
  parseSeedAdminConfig,
  SEED_ADMIN_CONSTRAINTS,
  seedAdmin,
  type PasswordHasher,
} from '../src/prisma/seedAdmin.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const config = parseSeedAdminConfig(process.env);
  const prisma = createPrismaClient({
    databaseUrl: env.DATABASE_URL,
    logQueries: env.NODE_ENV === NODE_ENV_VALUES.DEVELOPMENT,
  });

  const passwordHasher: PasswordHasher = {
    hash: (plainText: string) => bcrypt.hash(plainText, SEED_ADMIN_CONSTRAINTS.BCRYPT_SALT_ROUNDS),
  };

  try {
    const admin = await seedAdmin({
      config,
      passwordHasher,
      adminRepository: createPrismaAdminSeedRepository(prisma),
    });
    console.info(`Seeded admin account: ${admin.email} (role: ${admin.role}, id: ${admin.id})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Admin seed failed:', error);
  process.exitCode = 1;
});
