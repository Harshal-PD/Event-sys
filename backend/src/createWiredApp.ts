import type { PrismaClient } from '@prisma/client';
import type { Express } from 'express';
import { createApp } from './app.js';
import { PrismaBookingRepository } from './repositories/prisma/prismaBooking.repository.js';
import { PrismaEventRepository } from './repositories/prisma/prismaEvent.repository.js';
import { PrismaUserRepository } from './repositories/prisma/prismaUser.repository.js';
import { AuthService } from './services/auth.service.js';
import { BookingService } from './services/booking.service.js';
import { EventService } from './services/event.service.js';
import { BcryptPasswordService } from './services/password.service.js';
import { JwtTokenService } from './services/token.service.js';

export interface WiredAppOptions {
  prisma: PrismaClient;
  jwtSecret: string;
  jwtExpiresIn: string;
  corsOrigin?: string;
  bcryptSaltRounds?: number;
}

/**
 * Composition root wiring Prisma repositories and concrete services into Express.
 * Shared between runtime startup (server.ts) and PostgreSQL integration tests.
 */
export function createWiredApp(options: WiredAppOptions): Express {
  const userRepository = new PrismaUserRepository(options.prisma);
  const eventRepository = new PrismaEventRepository(options.prisma);
  const bookingRepository = new PrismaBookingRepository(options.prisma);

  const passwordService = new BcryptPasswordService(options.bcryptSaltRounds);
  const tokenService = new JwtTokenService(options.jwtSecret, options.jwtExpiresIn);

  const authService = new AuthService(userRepository, passwordService, tokenService);
  const eventService = new EventService(eventRepository);
  const bookingService = new BookingService(bookingRepository, eventRepository);

  return createApp({
    authService,
    eventService,
    bookingService,
    tokenService,
    ...(options.corsOrigin !== undefined ? { corsOrigin: options.corsOrigin } : {}),
  });
}
