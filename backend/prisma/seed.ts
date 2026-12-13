import bcrypt from 'bcrypt';
import { loadEnv, NODE_ENV_VALUES } from '../src/config/env.js';
import { createPrismaClient } from '../src/config/prisma.js';
import {
  parseSeedAdminConfig,
  SEED_ADMIN_CONSTRAINTS,
  seedAdmin,
  type AdminSeedRepository,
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

  const adminRepository: AdminSeedRepository = {
    upsertAdmin: (input) =>
      prisma.user.upsert({
        where: { email: input.email },
        update: {
          name: input.name,
          passwordHash: input.passwordHash,
          role: input.role,
        },
        create: {
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
          role: input.role,
        },
      }),
  };

  try {
    const admin = await seedAdmin({ config, passwordHasher, adminRepository });
    console.info(`Seeded admin account: ${admin.email} (role: ${admin.role}, id: ${admin.id})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Admin seed failed:', error);
  process.exitCode = 1;
});
