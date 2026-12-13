import { Prisma, PrismaClient } from '@prisma/client';

export interface DatabaseHealthClient {
  $queryRaw(query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]): Promise<unknown>;
}

export interface CreatePrismaClientOptions {
  databaseUrl: string;
  logQueries?: boolean;
}

export function createPrismaClient(options: CreatePrismaClientOptions): PrismaClient {
  return new PrismaClient({
    datasources: {
      db: {
        // Runtime queries use the pooled Supabase PgBouncer URL (DATABASE_URL).
        url: options.databaseUrl,
      },
    },
    log: options.logQueries ? ['query', 'warn', 'error'] : ['warn', 'error'],
  });
}

export async function checkDatabaseConnection(client: DatabaseHealthClient): Promise<void> {
  try {
    await client.$queryRaw`SELECT 1`;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Database connection failed: ${reason}`, { cause: error });
  }
}
