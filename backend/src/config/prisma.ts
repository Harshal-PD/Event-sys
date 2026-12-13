import { Prisma, PrismaClient } from '@prisma/client';

export interface DatabaseHealthClient {
  $queryRaw(query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]): Promise<unknown>;
}

export interface CreatePrismaClientOptions {
  databaseUrl: string;
  logQueries?: boolean;
}

const PRISMA_LOG_LEVELS = {
  VERBOSE: ['query', 'warn', 'error'] as Prisma.LogLevel[],
  DEFAULT: ['warn', 'error'] as Prisma.LogLevel[],
} as const;

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createPrismaClient(options: CreatePrismaClientOptions): PrismaClient {
  return new PrismaClient({
    datasources: {
      db: {
        // Runtime queries use the pooled Supabase PgBouncer URL (DATABASE_URL).
        url: options.databaseUrl,
      },
    },
    log: options.logQueries ? PRISMA_LOG_LEVELS.VERBOSE : PRISMA_LOG_LEVELS.DEFAULT,
  });
}

export async function checkDatabaseConnection(client: DatabaseHealthClient): Promise<void> {
  try {
    await client.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`Database connection failed: ${getErrorMessage(error)}`, { cause: error });
  }
}
