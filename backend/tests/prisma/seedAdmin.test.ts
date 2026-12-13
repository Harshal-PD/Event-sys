import { Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
  createPrismaAdminSeedRepository,
  parseSeedAdminConfig,
  seedAdmin,
  type AdminSeedRepository,
  type PasswordHasher,
  type PrismaUserUpsertClient,
} from '../../src/prisma/seedAdmin.js';

const VALID_SEED_ENV = {
  SEED_ADMIN_NAME: '  System Admin  ',
  SEED_ADMIN_EMAIL: '  Admin@EventSys.Local  ',
  SEED_ADMIN_PASSWORD: 'StrongAdminPassword123!',
} as const;

describe('parseSeedAdminConfig', () => {
  it('parses valid admin seed env vars and normalizes name and email', () => {
    const config = parseSeedAdminConfig(VALID_SEED_ENV);

    expect(config).toEqual({
      name: 'System Admin',
      email: 'admin@eventsys.local',
      password: 'StrongAdminPassword123!',
    });
  });

  it('rejects missing or blank SEED_ADMIN_NAME', () => {
    expect(() => parseSeedAdminConfig({ ...VALID_SEED_ENV, SEED_ADMIN_NAME: '   ' })).toThrow(
      /SEED_ADMIN_NAME/,
    );
  });

  it('rejects missing or invalid SEED_ADMIN_EMAIL', () => {
    expect(() =>
      parseSeedAdminConfig({ ...VALID_SEED_ENV, SEED_ADMIN_EMAIL: 'not-an-email' }),
    ).toThrow(/SEED_ADMIN_EMAIL/);
  });

  it('rejects missing or too-short SEED_ADMIN_PASSWORD', () => {
    expect(() => parseSeedAdminConfig({ ...VALID_SEED_ENV, SEED_ADMIN_PASSWORD: 'short' })).toThrow(
      /SEED_ADMIN_PASSWORD/,
    );
  });
});

describe('seedAdmin', () => {
  it('hashes the password and upserts the admin user with Role.admin without returning passwordHash', async () => {
    const hashedPassword = '$2b$12$mockedBcryptHashValue';
    const passwordHasher: PasswordHasher = {
      hash: vi.fn().mockResolvedValue(hashedPassword),
    };
    const adminRepository: AdminSeedRepository = {
      upsertAdmin: vi.fn().mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        name: 'System Admin',
        email: 'admin@eventsys.local',
        passwordHash: hashedPassword,
        role: Role.admin,
      }),
    };

    const config = parseSeedAdminConfig(VALID_SEED_ENV);
    const result = await seedAdmin({ config, passwordHasher, adminRepository });

    expect(passwordHasher.hash).toHaveBeenCalledWith('StrongAdminPassword123!');
    expect(adminRepository.upsertAdmin).toHaveBeenCalledWith({
      name: 'System Admin',
      email: 'admin@eventsys.local',
      passwordHash: hashedPassword,
      role: Role.admin,
    });
    expect(result).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'System Admin',
      email: 'admin@eventsys.local',
      role: Role.admin,
    });
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('is idempotent when called multiple times with the same admin email', async () => {
    const passwordHasher: PasswordHasher = {
      hash: vi.fn().mockResolvedValue('$2b$12$mockedHash'),
    };
    const adminRepository: AdminSeedRepository = {
      upsertAdmin: vi.fn().mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        name: 'System Admin',
        email: 'admin@eventsys.local',
        passwordHash: '$2b$12$mockedHash',
        role: Role.admin,
      }),
    };

    const config = parseSeedAdminConfig(VALID_SEED_ENV);
    const first = await seedAdmin({ config, passwordHasher, adminRepository });
    const second = await seedAdmin({ config, passwordHasher, adminRepository });

    expect(adminRepository.upsertAdmin).toHaveBeenCalledTimes(2);
    expect(second).toEqual(first);
  });
});

describe('createPrismaAdminSeedRepository', () => {
  it('delegates upsertAdmin to Prisma user.upsert keyed by email', async () => {
    const upsertedRecord = {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'System Admin',
      email: 'admin@eventsys.local',
      passwordHash: '$2b$12$hashed',
      role: Role.admin,
    };
    const mockPrisma: PrismaUserUpsertClient = {
      user: {
        upsert: vi.fn().mockResolvedValue(upsertedRecord),
      },
    };

    const repository = createPrismaAdminSeedRepository(mockPrisma);
    const result = await repository.upsertAdmin({
      name: 'System Admin',
      email: 'admin@eventsys.local',
      passwordHash: '$2b$12$hashed',
      role: Role.admin,
    });

    expect(mockPrisma.user.upsert).toHaveBeenCalledWith({
      where: { email: 'admin@eventsys.local' },
      update: {
        name: 'System Admin',
        passwordHash: '$2b$12$hashed',
        role: Role.admin,
      },
      create: {
        name: 'System Admin',
        email: 'admin@eventsys.local',
        passwordHash: '$2b$12$hashed',
        role: Role.admin,
      },
    });
    expect(result).toEqual(upsertedRecord);
  });
});
