import fs from 'node:fs';
import path from 'node:path';
import { Role, type PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createPrismaClient } from '../../src/config/prisma.js';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { HTTP_STATUS } from '../../src/constants/httpStatus.js';
import { PrismaBookingRepository } from '../../src/repositories/prisma/prismaBooking.repository.js';
import { PrismaEventRepository } from '../../src/repositories/prisma/prismaEvent.repository.js';
import { PrismaUserRepository } from '../../src/repositories/prisma/prismaUser.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import { BookingService } from '../../src/services/booking.service.js';
import { EventService } from '../../src/services/event.service.js';
import { BcryptPasswordService } from '../../src/services/password.service.js';
import { JwtTokenService } from '../../src/services/token.service.js';

const envTestPath = path.resolve(process.cwd(), '.env.test');
const parsedTestEnv = fs.existsSync(envTestPath)
  ? dotenv.parse(fs.readFileSync(envTestPath, 'utf8'))
  : {};
const testDatabaseUrl = process.env['TEST_DATABASE_URL'] ?? parsedTestEnv['DATABASE_URL'];
const hasTestDatabase = Boolean(testDatabaseUrl && !testDatabaseUrl.includes('[TEST-PROJECT-REF]'));

describe.skipIf(!hasTestDatabase)(
  'PostgreSQL Test-DB Integration & Atomic Concurrency Suite',
  () => {
    let prisma: PrismaClient;
    let app: Express;
    let passwordService: BcryptPasswordService;

    beforeAll(async () => {
      prisma = createPrismaClient({
        databaseUrl: testDatabaseUrl!,
        logQueries: false,
      });
      await prisma.$connect();

      passwordService = new BcryptPasswordService(4);
      const tokenService = new JwtTokenService(
        'integration-test-jwt-secret-key-at-least-32-chars',
        '1h',
      );
      const userRepository = new PrismaUserRepository(prisma);
      const eventRepository = new PrismaEventRepository(prisma);
      const bookingRepository = new PrismaBookingRepository(prisma);

      app = createApp({
        authService: new AuthService(userRepository, passwordService, tokenService),
        eventService: new EventService(eventRepository),
        bookingService: new BookingService(bookingRepository, eventRepository),
        tokenService,
      });
    });

    beforeEach(async () => {
      await prisma.booking.deleteMany();
      await prisma.event.deleteMany();
      await prisma.user.deleteMany();
    });

    afterAll(async () => {
      await prisma.$disconnect();
    });

    it('prevents overselling across 10 parallel PostgreSQL transactions competing for 3 seats', async () => {
      const adminPasswordHash = await passwordService.hash('AdminPassword123!');
      await prisma.user.create({
        data: {
          name: 'Seeded Admin',
          email: 'admin@test.eventsys.local',
          passwordHash: adminPasswordHash,
          role: Role.admin,
        },
      });

      const adminLogin = await request(app).post('/api/auth/login').send({
        email: 'admin@test.eventsys.local',
        password: 'AdminPassword123!',
      });
      const adminToken = adminLogin.body.token as string;

      const userReg = await request(app).post('/api/auth/register').send({
        name: 'Concurrent Buyer',
        email: 'buyer@test.eventsys.local',
        password: 'BuyerPassword123!',
      });
      const buyerToken = userReg.body.token as string;

      const createdEvent = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'PG-RACE-03',
          name: 'Postgres Atomic Concurrency Test',
          venue: 'Supabase Arena',
          category: 'concert',
          startsAt: new Date(Date.now() + 86_400_000).toISOString(),
          ticketPrice: 75,
          seatsAvailable: 3,
        });
      const eventId = createdEvent.body.event.id as string;

      const burst = await Promise.all(
        Array.from({ length: 10 }, () =>
          request(app)
            .post(`/api/events/${eventId}/book`)
            .set('Authorization', `Bearer ${buyerToken}`)
            .send({ tickets: 1 }),
        ),
      );

      const confirmed = burst.filter((res) => res.status === HTTP_STATUS.CREATED);
      const rejected = burst.filter((res) => res.status === HTTP_STATUS.CONFLICT);

      expect(confirmed).toHaveLength(3);
      expect(rejected).toHaveLength(7);
      for (const res of rejected) {
        expect(res.body.error.code).toBe(ERROR_CODES.INSUFFICIENT_SEATS);
      }

      const eventInDb = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
      expect(eventInDb.seatsAvailable).toBe(0);

      const bookingsInDb = await prisma.booking.findMany({ where: { eventId } });
      expect(bookingsInDb).toHaveLength(3);
    });
  },
);
