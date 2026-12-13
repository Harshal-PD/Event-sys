import { describe, expect, it, vi } from 'vitest';
import {
  checkDatabaseConnection,
  createPrismaClient,
  type DatabaseHealthClient,
} from '../../src/config/prisma.js';

describe('createPrismaClient', () => {
  it('creates a PrismaClient instance configured with the provided pooled DATABASE_URL', () => {
    const client = createPrismaClient({
      databaseUrl:
        'postgresql://postgres.projref:secret@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true',
      logQueries: false,
    });

    expect(client).toBeDefined();
    expect(typeof client.$connect).toBe('function');
    expect(typeof client.$disconnect).toBe('function');
    expect(typeof client.$transaction).toBe('function');
  });
});

describe('checkDatabaseConnection', () => {
  it('resolves when the database responds to a health-check query', async () => {
    const mockClient: DatabaseHealthClient = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    await expect(checkDatabaseConnection(mockClient)).resolves.toBeUndefined();
    expect(mockClient.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('throws a clear error when the database connectivity check fails', async () => {
    const mockClient: DatabaseHealthClient = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('connection refused')),
    };

    await expect(checkDatabaseConnection(mockClient)).rejects.toThrow(
      /database connection failed.*connection refused/i,
    );
  });
});
