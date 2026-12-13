import { Role } from '@prisma/client';
import { z } from 'zod';
import { formatZodIssues } from '../utils/formatZodIssues.js';

export const SEED_ADMIN_CONSTRAINTS = {
  MIN_PASSWORD_LENGTH: 8,
  MAX_NAME_LENGTH: 120,
  MAX_EMAIL_LENGTH: 255,
  BCRYPT_SALT_ROUNDS: 12,
} as const;

export interface SeedAdminConfig {
  name: string;
  email: string;
  password: string;
}

export interface PasswordHasher {
  hash(plainText: string): Promise<string>;
}

export interface UpsertAdminInput {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface SeededUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface AdminSeedRepository {
  upsertAdmin(input: UpsertAdminInput): Promise<SeededUserRecord>;
}

export interface PrismaUserUpsertClient {
  user: {
    upsert(args: {
      where: { email: string };
      update: { name: string; passwordHash: string; role: Role };
      create: { name: string; email: string; passwordHash: string; role: Role };
    }): Promise<SeededUserRecord>;
  };
}

export function createPrismaAdminSeedRepository(
  prisma: PrismaUserUpsertClient,
): AdminSeedRepository {
  return {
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
}

export interface SeededAdminProfile {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface SeedAdminDependencies {
  config: SeedAdminConfig;
  passwordHasher: PasswordHasher;
  adminRepository: AdminSeedRepository;
}

const seedAdminEnvSchema = z.object({
  SEED_ADMIN_NAME: z
    .string()
    .trim()
    .min(1, 'is required')
    .max(SEED_ADMIN_CONSTRAINTS.MAX_NAME_LENGTH),
  SEED_ADMIN_EMAIL: z
    .string()
    .trim()
    .toLowerCase()
    .max(SEED_ADMIN_CONSTRAINTS.MAX_EMAIL_LENGTH)
    .pipe(z.email('must be a valid email address')),
  SEED_ADMIN_PASSWORD: z
    .string()
    .min(
      SEED_ADMIN_CONSTRAINTS.MIN_PASSWORD_LENGTH,
      `must be at least ${SEED_ADMIN_CONSTRAINTS.MIN_PASSWORD_LENGTH} characters`,
    ),
});

export function parseSeedAdminConfig(rawEnv: Record<string, string | undefined>): SeedAdminConfig {
  const result = seedAdminEnvSchema.safeParse(rawEnv);

  if (!result.success) {
    throw new Error(
      `Invalid admin seed configuration — ${formatZodIssues(result.error.issues, 'SEED_ADMIN')}`,
    );
  }

  return {
    name: result.data.SEED_ADMIN_NAME,
    email: result.data.SEED_ADMIN_EMAIL,
    password: result.data.SEED_ADMIN_PASSWORD,
  };
}

export async function seedAdmin({
  config,
  passwordHasher,
  adminRepository,
}: SeedAdminDependencies): Promise<SeededAdminProfile> {
  const passwordHash = await passwordHasher.hash(config.password);

  // Admins are provisioned exclusively via seeding (never via public registration).
  const seededUser = await adminRepository.upsertAdmin({
    name: config.name,
    email: config.email,
    passwordHash,
    role: Role.admin,
  });

  return {
    id: seededUser.id,
    name: seededUser.name,
    email: seededUser.email,
    role: seededUser.role,
  };
}
