import { createApp } from './app.js';
import { loadEnv, NODE_ENV_VALUES } from './config/env.js';
import { checkDatabaseConnection, createPrismaClient } from './config/prisma.js';
import { PrismaBookingRepository } from './repositories/prisma/prismaBooking.repository.js';
import { PrismaEventRepository } from './repositories/prisma/prismaEvent.repository.js';
import { PrismaUserRepository } from './repositories/prisma/prismaUser.repository.js';
import { AuthService } from './services/auth.service.js';
import { BookingService } from './services/booking.service.js';
import { EventService } from './services/event.service.js';
import { BcryptPasswordService } from './services/password.service.js';
import { JwtTokenService } from './services/token.service.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const prisma = createPrismaClient({
    databaseUrl: env.DATABASE_URL,
    logQueries: env.NODE_ENV === NODE_ENV_VALUES.DEVELOPMENT,
  });

  await checkDatabaseConnection(prisma);

  const userRepository = new PrismaUserRepository(prisma);
  const eventRepository = new PrismaEventRepository(prisma);
  const bookingRepository = new PrismaBookingRepository(prisma);

  const passwordService = new BcryptPasswordService();
  const tokenService = new JwtTokenService(env.JWT_SECRET, env.JWT_EXPIRES_IN);

  const authService = new AuthService(userRepository, passwordService, tokenService);
  const eventService = new EventService(eventRepository);
  const bookingService = new BookingService(bookingRepository, eventRepository);

  const app = createApp({
    authService,
    eventService,
    bookingService,
    tokenService,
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
