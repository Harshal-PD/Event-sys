import { randomUUID } from 'node:crypto';
import { Prisma, Role } from '@prisma/client';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { HTTP_STATUS } from '../../src/constants/httpStatus.js';
import type {
  CreateEventRecordInput,
  EventRecord,
  EventSearchFilters,
  IEventRepository,
  UpdateEventRecordInput,
} from '../../src/repositories/interfaces/event.repository.interface.js';
import type {
  CreateUserInput,
  IUserRepository,
  UserRecord,
} from '../../src/repositories/interfaces/user.repository.interface.js';
import { AuthService } from '../../src/services/auth.service.js';
import { EventService } from '../../src/services/event.service.js';
import { BcryptPasswordService } from '../../src/services/password.service.js';
import { JwtTokenService } from '../../src/services/token.service.js';

const TEST_JWT_SECRET = 'events-supertest-jwt-secret-at-least-32-chars';
const FIXED_NOW = new Date('2026-12-13T12:00:00.000Z');

class InMemoryUserRepository implements IUserRepository {
  private readonly users = new Map<string, UserRecord>();

  async findByEmail(email: string): Promise<UserRecord | null> {
    for (const u of this.users.values()) {
      if (u.email === email) return u;
    }
    return null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    const user: UserRecord = {
      id: randomUUID(),
      ...input,
      createdAt: FIXED_NOW,
    };
    this.users.set(user.id, user);
    return user;
  }
}

class InMemoryEventRepository implements IEventRepository {
  private readonly events = new Map<string, EventRecord>();

  async create(input: CreateEventRecordInput): Promise<EventRecord> {
    const record: EventRecord = {
      id: randomUUID(),
      eventCode: input.eventCode,
      name: input.name,
      venue: input.venue,
      category: input.category,
      startsAt: input.startsAt,
      ticketPrice: new Prisma.Decimal(input.ticketPrice.toFixed(2)),
      seatsAvailable: input.seatsAvailable,
      createdAt: FIXED_NOW,
    };
    this.events.set(record.id, record);
    return record;
  }

  async findById(id: string): Promise<EventRecord | null> {
    return this.events.get(id) ?? null;
  }

  async findByEventCode(eventCode: string): Promise<EventRecord | null> {
    for (const event of this.events.values()) {
      if (event.eventCode === eventCode) return event;
    }
    return null;
  }

  async findUpcoming(after: Date): Promise<EventRecord[]> {
    return [...this.events.values()]
      .filter((event) => event.startsAt.getTime() > after.getTime())
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async search(filters: EventSearchFilters): Promise<EventRecord[]> {
    return [...this.events.values()]
      .filter((event) => {
        if (filters.name && !event.name.toLowerCase().includes(filters.name.toLowerCase())) {
          return false;
        }
        if (filters.venue && !event.venue.toLowerCase().includes(filters.venue.toLowerCase())) {
          return false;
        }
        if (filters.category && event.category.toLowerCase() !== filters.category.toLowerCase()) {
          return false;
        }
        if (filters.startDate && event.startsAt.getTime() < filters.startDate.getTime()) {
          return false;
        }
        if (filters.endDate && event.startsAt.getTime() > filters.endDate.getTime()) {
          return false;
        }
        const price = Number(event.ticketPrice);
        if (filters.minPrice !== undefined && price < filters.minPrice) {
          return false;
        }
        if (filters.maxPrice !== undefined && price > filters.maxPrice) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async update(id: string, input: UpdateEventRecordInput): Promise<EventRecord> {
    const existing = this.events.get(id);
    if (!existing) {
      throw new Error('Event not found');
    }
    const updated: EventRecord = {
      ...existing,
      ...(input.eventCode !== undefined ? { eventCode: input.eventCode } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.venue !== undefined ? { venue: input.venue } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
      ...(input.ticketPrice !== undefined
        ? { ticketPrice: new Prisma.Decimal(input.ticketPrice.toFixed(2)) }
        : {}),
      ...(input.seatsAvailable !== undefined ? { seatsAvailable: input.seatsAvailable } : {}),
    };
    this.events.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<void> {
    this.events.delete(id);
  }

  async incrementSeats(id: string, seatsToAdd: number): Promise<EventRecord> {
    const existing = this.events.get(id);
    if (!existing) {
      throw new Error('Event not found');
    }
    const updated: EventRecord = {
      ...existing,
      seatsAvailable: existing.seatsAvailable + seatsToAdd,
    };
    this.events.set(id, updated);
    return updated;
  }
}

function buildTestHarness() {
  const userRepository = new InMemoryUserRepository();
  const eventRepository = new InMemoryEventRepository();
  const passwordService = new BcryptPasswordService(4);
  const tokenService = new JwtTokenService(TEST_JWT_SECRET, '1h');
  const authService = new AuthService(userRepository, passwordService, tokenService);
  const eventService = new EventService(eventRepository, () => FIXED_NOW);

  const app = createApp({
    authService,
    eventService,
    tokenService,
  });

  const userToken = tokenService.sign({
    sub: '11111111-1111-4111-8111-111111111111',
    email: 'user@example.com',
    role: Role.user,
  });

  const adminToken = tokenService.sign({
    sub: '99999999-9999-4999-8999-999999999999',
    email: 'admin@eventsys.local',
    role: Role.admin,
  });

  return { app, eventRepository, userToken, adminToken };
}

describe('/api/events HTTP Endpoints', () => {
  it('requires a valid JWT on all /api/events endpoints and enforces Admin RBAC on mutations', async () => {
    const { app, userToken } = buildTestHarness();

    const unauthList = await request(app).get('/api/events');
    expect(unauthList.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(unauthList.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    const userCreate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        eventCode: 'EVT-1',
        name: 'Concert',
        venue: 'Stadium',
        category: 'concert',
        startsAt: '2027-05-01T18:00:00.000Z',
        ticketPrice: 75,
        seatsAvailable: 100,
      });
    expect(userCreate.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(userCreate.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

    const sampleId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    const userUpdate = await request(app)
      .put(`/api/events/${sampleId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'New Name' });
    expect(userUpdate.status).toBe(HTTP_STATUS.FORBIDDEN);

    const userDelete = await request(app)
      .delete(`/api/events/${sampleId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(userDelete.status).toBe(HTTP_STATUS.FORBIDDEN);

    const userAddSeats = await request(app)
      .post(`/api/events/${sampleId}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 20 });
    expect(userAddSeats.status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it('allows admins to create events (201), rejects duplicate eventCode (409), and filters upcoming events in GET /api/events', async () => {
    const { app, adminToken, userToken } = buildTestHarness();

    const futureRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'JAZZ-2027',
        name: 'Midnight Jazz Live',
        venue: 'Blue Note Hall',
        category: 'concert',
        startsAt: '2027-04-10T20:00:00.000Z',
        ticketPrice: 59.99,
        seatsAvailable: 120,
      });

    expect(futureRes.status).toBe(HTTP_STATUS.CREATED);
    expect(futureRes.body.event).toMatchObject({
      eventCode: 'JAZZ-2027',
      name: 'Midnight Jazz Live',
      ticketPrice: 59.99,
      seatsAvailable: 120,
    });

    // Past event created in DB should NOT appear in GET /api/events (upcoming only)
    await request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send({
      eventCode: 'PAST-2025',
      name: 'Old Festival',
      venue: 'Old Park',
      category: 'concert',
      startsAt: '2025-01-10T20:00:00.000Z',
      ticketPrice: 25,
      seatsAvailable: 50,
    });

    const duplicateRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'JAZZ-2027',
        name: 'Another Jazz Night',
        venue: 'Club',
        category: 'concert',
        startsAt: '2027-06-01T20:00:00.000Z',
        ticketPrice: 40,
        seatsAvailable: 80,
      });

    expect(duplicateRes.status).toBe(HTTP_STATUS.CONFLICT);
    expect(duplicateRes.body).toEqual({
      error: {
        code: ERROR_CODES.EVENT_CODE_ALREADY_EXISTS,
        message: expect.any(String),
      },
    });

    const listRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userToken}`);

    expect(listRes.status).toBe(HTTP_STATUS.OK);
    expect(listRes.body.events).toHaveLength(1);
    expect(listRes.body.events[0]?.eventCode).toBe('JAZZ-2027');
  });

  it('supports GET /api/events/search across name, venue, category, date range, and price range', async () => {
    const { app, adminToken, userToken } = buildTestHarness();

    await request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send({
      eventCode: 'TECH-01',
      name: 'Cloud Native Conf',
      venue: 'Metro Convention Center',
      category: 'conference',
      startsAt: '2027-03-10T09:00:00.000Z',
      ticketPrice: 200,
      seatsAvailable: 300,
    });

    await request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send({
      eventCode: 'SPORT-01',
      name: 'Championship Finals',
      venue: 'City Arena',
      category: 'sports',
      startsAt: '2027-07-20T19:00:00.000Z',
      ticketPrice: 85,
      seatsAvailable: 500,
    });

    const byNameAndPrice = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${userToken}`)
      .query({ name: 'cloud', minPrice: '150', maxPrice: '250' });

    expect(byNameAndPrice.status).toBe(HTTP_STATUS.OK);
    expect(byNameAndPrice.body.events).toHaveLength(1);
    expect(byNameAndPrice.body.events[0]?.eventCode).toBe('TECH-01');

    const byCategoryAndDate = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${userToken}`)
      .query({
        category: 'sports',
        startDate: '2027-07-01T00:00:00.000Z',
        endDate: '2027-08-01T00:00:00.000Z',
      });

    expect(byCategoryAndDate.status).toBe(HTTP_STATUS.OK);
    expect(byCategoryAndDate.body.events).toHaveLength(1);
    expect(byCategoryAndDate.body.events[0]?.eventCode).toBe('SPORT-01');

    const invalidRange = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${userToken}`)
      .query({ minPrice: '300', maxPrice: '100' });

    expect(invalidRange.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(invalidRange.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it('supports PUT /api/events/:id (with 409 duplicate code check), POST /:id/add-seats, and DELETE /:id', async () => {
    const { app, adminToken, userToken } = buildTestHarness();

    const first = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'THEATRE-01',
        name: 'Hamlet',
        venue: 'Royal Theatre',
        category: 'theatre',
        startsAt: '2027-05-15T19:30:00.000Z',
        ticketPrice: 95,
        seatsAvailable: 60,
      });

    await request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send({
      eventCode: 'THEATRE-02',
      name: 'Macbeth',
      venue: 'Royal Theatre',
      category: 'theatre',
      startsAt: '2027-05-22T19:30:00.000Z',
      ticketPrice: 95,
      seatsAvailable: 60,
    });

    const eventId = first.body.event.id as string;

    const collidingUpdate = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ eventCode: 'THEATRE-02' });

    expect(collidingUpdate.status).toBe(HTTP_STATUS.CONFLICT);
    expect(collidingUpdate.body.error.code).toBe(ERROR_CODES.EVENT_CODE_ALREADY_EXISTS);

    const validUpdate = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ venue: 'Grand Royal Stage', ticketPrice: 110 });

    expect(validUpdate.status).toBe(HTTP_STATUS.OK);
    expect(validUpdate.body.event.venue).toBe('Grand Royal Stage');
    expect(validUpdate.body.event.ticketPrice).toBe(110);

    const invalidAddSeats = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 0 });
    expect(invalidAddSeats.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(invalidAddSeats.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    const addSeatsRes = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 40 });

    expect(addSeatsRes.status).toBe(HTTP_STATUS.OK);
    expect(addSeatsRes.body.event.seatsAvailable).toBe(100);

    const deleteRes = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(HTTP_STATUS.NO_CONTENT);

    const listAfterDelete = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userToken}`);
    expect(listAfterDelete.body.events).toHaveLength(1);
    expect(listAfterDelete.body.events[0]?.eventCode).toBe('THEATRE-02');
  });
});
