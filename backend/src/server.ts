import { loadEnv, NODE_ENV_VALUES } from './config/env.js';
import { checkDatabaseConnection, createPrismaClient } from './config/prisma.js';
import { createWiredApp } from './createWiredApp.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const prisma = createPrismaClient({
    databaseUrl: env.DATABASE_URL,
    logQueries: env.NODE_ENV === NODE_ENV_VALUES.DEVELOPMENT,
  });

  await checkDatabaseConnection(prisma);

  const app = createWiredApp({
    prisma,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    corsOrigin: env.CORS_ORIGIN,
  });

  const server = app.listen(env.PORT, () => {
    console.info(`Event Ticket Booking API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = (signal: string) => {
    console.info(`Received ${signal}; shutting down gracefully...`);
    server.close(() => {
      void prisma.$disconnect().finally(() => {
        process.exit(0);
      });
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((error: unknown) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
