import { randomUUID } from 'node:crypto';
import { BookingStatus, Role } from '@prisma/client';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { HTTP_STATUS } from '../../src/constants/httpStatus.js';
import { AppError } from '../../src/errors/AppError.js';
import type {
  AtomicBookTicketsInput,
  AtomicCancelBookingInput,
  BookingWithEventRecord,
  IBookingRepository,
} from '../../src/repositories/interfaces/booking.repository.interface.js';
import { AuthService } from '../../src/services/auth.service.js';
import { BookingService } from '../../src/services/booking.service.js';
import { EventService } from '../../src/services/event.service.js';
import { BcryptPasswordService } from '../../src/services/password.service.js';
import { JwtTokenService } from '../../src/services/token.service.js';
import {
  InMemoryEventRepository,
  InMemoryUserRepository,
} from '../helpers/inMemoryRepositories.js';

const TEST_JWT_SECRET = 'bookings-supertest-jwt-secret-at-least-32-chars';

/**
 * Simulates PostgreSQL row-level atomic UPDATE locking with an async mutex
 * so concurrent Promise.all HTTP requests interleave across async boundaries
 * while atomic seat updates remain serialized just like PostgreSQL row locks.
 */
class AtomicInMemoryBookingRepository implements IBookingRepository {
  private readonly bookings = new Map<string, Omit<BookingWithEventRecord, 'event'>>();
  private lockQueue: Promise<void> = Promise.resolve();

  constructor(private readonly eventRepository: InMemoryEventRepository) {}

  private async withRowLock<T>(work: () => Promise<T>): Promise<T> {
    const previous = this.lockQueue;
    let release!: () => void;
    this.lockQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      // Yield a microtask inside the critical section to surface any race bugs outside the lock.
      await Promise.resolve();
      return await work();
    } finally {
      release();
    }
  }

  async createBookingAtomically(input: AtomicBookTicketsInput): Promise<BookingWithEventRecord> {
    return this.withRowLock(async () => {
      const eventsMap = this.eventRepository.getMap();
      const event = eventsMap.get(input.eventId);
      if (!event) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.EVENT_NOT_FOUND, 'Event not found.');
      }
      if (event.startsAt.getTime() <= input.now.getTime()) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          ERROR_CODES.PAST_EVENT,
          'Cannot book tickets for an event that has already started.',
        );
      }
      if (event.seatsAvailable < input.tickets) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          ERROR_CODES.INSUFFICIENT_SEATS,
          'Not enough seats available for this event.',
        );
      }

      const updatedEvent = {
        ...event,
        seatsAvailable: event.seatsAvailable - input.tickets,
      };
      eventsMap.set(event.id, updatedEvent);

      const booking = {
        id: randomUUID(),
        userId: input.userId,
        eventId: input.eventId,
        tickets: input.tickets,
        totalPrice: event.ticketPrice.mul(input.tickets),
        bookedAt: input.now,
        status: BookingStatus.confirmed,
        cancelledAt: null,
      };
      this.bookings.set(booking.id, booking);

      return {
        ...booking,
        event: updatedEvent,
      };
    });
  }

  async findByIdWithEvent(id: string): Promise<BookingWithEventRecord | null> {
    const booking = this.bookings.get(id);
    if (!booking) return null;
    const event = await this.eventRepository.findById(booking.eventId);
    if (!event) return null;
    return { ...booking, event };
  }

  async findByUserId(userId: string): Promise<BookingWithEventRecord[]> {
    const result: BookingWithEventRecord[] = [];
    for (const booking of this.bookings.values()) {
      if (booking.userId === userId) {
        const event = await this.eventRepository.findById(booking.eventId);
        if (event) {
          result.push({ ...booking, event });
        }
      }
    }
    return result.sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime());
  }

  async cancelBookingAtomically(input: AtomicCancelBookingInput): Promise<BookingWithEventRecord> {
    return this.withRowLock(async () => {
      const booking = this.bookings.get(input.bookingId);
      if (!booking) {
        throw new AppError(
          HTTP_STATUS.NOT_FOUND,
          ERROR_CODES.BOOKING_NOT_FOUND,
          'Booking not found.',
        );
      }
      if (booking.userId !== input.requesterId) {
        throw new AppError(
          HTTP_STATUS.FORBIDDEN,
          ERROR_CODES.FORBIDDEN,
          'You can only cancel your own bookings.',
        );
      }
      if (booking.status !== BookingStatus.confirmed) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          ERROR_CODES.BOOKING_ALREADY_CANCELLED,
          'Booking has already been cancelled.',
        );
      }

      const eventsMap = this.eventRepository.getMap();
      const event = eventsMap.get(booking.eventId);
      if (!event) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.EVENT_NOT_FOUND, 'Event not found.');
      }
      if (event.startsAt.getTime() <= input.now.getTime()) {
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          ERROR_CODES.PAST_EVENT,
          'Cannot cancel a booking after the event has started.',
        );
      }

      const updatedEvent = {
        ...event,
        seatsAvailable: event.seatsAvailable + booking.tickets,
      };
      eventsMap.set(event.id, updatedEvent);

      const updatedBooking = {
        ...booking,
        status: BookingStatus.cancelled,
        cancelledAt: input.now,
      };
      this.bookings.set(booking.id, updatedBooking);

      return {
        ...updatedBooking,
        event: updatedEvent,
      };
    });
  }
}

function buildBookingTestHarness(initialNow = new Date('2026-12-13T12:00:00.000Z')) {
  let currentNow = initialNow;
  const clock = () => currentNow;
  const setNow = (next: Date) => {
    currentNow = next;
  };

  const userRepository = new InMemoryUserRepository();
  const eventRepository = new InMemoryEventRepository();
  const bookingRepository = new AtomicInMemoryBookingRepository(eventRepository);
  const passwordService = new BcryptPasswordService(4);
  const tokenService = new JwtTokenService(TEST_JWT_SECRET, '1h');

  const authService = new AuthService(userRepository, passwordService, tokenService);
  const eventService = new EventService(eventRepository, clock);
  const bookingService = new BookingService(bookingRepository, eventRepository, clock);

  const app = createApp({
    authService,
    eventService,
    bookingService,
    tokenService,
  });

  const userOneToken = tokenService.sign({
    sub: '11111111-1111-4111-8111-111111111111',
    email: 'alice@example.com',
    role: Role.user,
  });

  const userTwoToken = tokenService.sign({
    sub: '22222222-2222-4222-8222-222222222222',
    email: 'bob@example.com',
    role: Role.user,
  });

  const adminToken = tokenService.sign({
    sub: '99999999-9999-4999-8999-999999999999',
    email: 'admin@eventsys.local',
    role: Role.admin,
  });

  return { app, eventRepository, userOneToken, userTwoToken, adminToken, setNow };
}

describe('Bookings & Cancellation HTTP Endpoints', () => {
  it('requires JWT on booking endpoints, snapshots totalPrice at booking time, and lists GET /api/bookings/me', async () => {
    const { app, adminToken, userOneToken } = buildBookingTestHarness();

    const unauthMe = await request(app).get('/api/bookings/me');
    expect(unauthMe.status).toBe(HTTP_STATUS.UNAUTHORIZED);

    const createdEvent = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'LIVE-100',
        name: 'Acoustic Evening',
        venue: 'Riverfront Stage',
        category: 'concert',
        startsAt: '2027-04-01T19:00:00.000Z',
        ticketPrice: 50,
        seatsAvailable: 10,
      });
    const eventId = createdEvent.body.event.id as string;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userOneToken}`)
      .send({ tickets: 3 });

    expect(bookRes.status).toBe(HTTP_STATUS.CREATED);
    expect(bookRes.body.booking).toMatchObject({
      eventId,
      tickets: 3,
      totalPrice: 150,
      status: 'confirmed',
      cancelledAt: null,
    });

    // Admin subsequently raises ticketPrice to 80 — existing booking totalPrice snapshot MUST stay 150.
    await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 80 });

    const myBookings = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userOneToken}`);

    expect(myBookings.status).toBe(HTTP_STATUS.OK);
    expect(myBookings.body.bookings).toHaveLength(1);
    expect(myBookings.body.bookings[0]?.totalPrice).toBe(150);

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userOneToken}`);
    expect(eventsRes.body.events[0]?.seatsAvailable).toBe(7);
  });

  it('rejects invalid ticket counts, insufficient seats (leaving seatsAvailable unchanged), and past events', async () => {
    const { app, adminToken, userOneToken } = buildBookingTestHarness();

    const futureEventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'SMALL-05',
        name: 'Intimate Workshop',
        venue: 'Studio B',
        category: 'conference',
        startsAt: '2027-04-15T10:00:00.000Z',
        ticketPrice: 30,
        seatsAvailable: 5,
      });
    const futureId = futureEventRes.body.event.id as string;

    const zeroTickets = await request(app)
      .post(`/api/events/${futureId}/book`)
      .set('Authorization', `Bearer ${userOneToken}`)
      .send({ tickets: 0 });
    expect(zeroTickets.status).toBe(HTTP_STATUS.BAD_REQUEST);

    const fractionalTickets = await request(app)
      .post(`/api/events/${futureId}/book`)
      .set('Authorization', `Bearer ${userOneToken}`)
      .send({ tickets: 2.5 });
    expect(fractionalTickets.status).toBe(HTTP_STATUS.BAD_REQUEST);

    const tooMany = await request(app)
      .post(`/api/events/${futureId}/book`)
      .set('Authorization', `Bearer ${userOneToken}`)
      .send({ tickets: 6 });
    expect(tooMany.status).toBe(HTTP_STATUS.CONFLICT);
    expect(tooMany.body.error.code).toBe(ERROR_CODES.INSUFFICIENT_SEATS);

    // Verify seatsAvailable stayed untouched at 5 after all failed attempts
    const checkEvents = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userOneToken}`);
    expect(checkEvents.body.events[0]?.seatsAvailable).toBe(5);

    const pastEventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PAST-99',
        name: 'Yesterday Show',
        venue: 'Hall',
        category: 'theatre',
        startsAt: '2026-12-01T10:00:00.000Z',
        ticketPrice: 40,
        seatsAvailable: 20,
      });
    const pastId = pastEventRes.body.event.id as string;

    const pastBook = await request(app)
      .post(`/api/events/${pastId}/book`)
      .set('Authorization', `Bearer ${userOneToken}`)
      .send({ tickets: 1 });
    expect(pastBook.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(pastBook.body.error.code).toBe(ERROR_CODES.PAST_EVENT);
  });

  it('enforces cancellation rules: owner-only, before event start, returns seats, and rejects cancelling twice', async () => {
    const { app, adminToken, userOneToken, userTwoToken, setNow } = buildBookingTestHarness();

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'CANCEL-01',
        name: 'Comedy Special',
        venue: 'Laugh Club',
        category: 'theatre',
        startsAt: '2027-05-01T20:00:00.000Z',
        ticketPrice: 45,
        seatsAvailable: 10,
      });
    const eventId = eventRes.body.event.id as string;

    const bookingOne = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userOneToken}`)
      .send({ tickets: 4 });
    const bookingOneId = bookingOne.body.booking.id as string;

    const bookingTwo = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userOneToken}`)
      .send({ tickets: 2 });
    const bookingTwoId = bookingTwo.body.booking.id as string;

    // Non-owner cannot cancel userOne's booking
    const nonOwnerCancel = await request(app)
      .post(`/api/bookings/${bookingOneId}/cancel`)
      .set('Authorization', `Bearer ${userTwoToken}`);
    expect(nonOwnerCancel.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(nonOwnerCancel.body.error.code).toBe(ERROR_CODES.FORBIDDEN);

    // Owner cancels bookingOne before event starts -> 4 seats returned (4 + 4 = 8 available)
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingOneId}/cancel`)
      .set('Authorization', `Bearer ${userOneToken}`);
    expect(cancelRes.status).toBe(HTTP_STATUS.OK);
    expect(cancelRes.body.booking.status).toBe('cancelled');
    expect(cancelRes.body.booking.cancelledAt).toEqual(expect.any(String));

    // Cancelling twice is rejected
    const secondCancel = await request(app)
      .post(`/api/bookings/${bookingOneId}/cancel`)
      .set('Authorization', `Bearer ${userOneToken}`);
    expect(secondCancel.status).toBe(HTTP_STATUS.CONFLICT);
    expect(secondCancel.body.error.code).toBe(ERROR_CODES.BOOKING_ALREADY_CANCELLED);

    const listAfterCancel = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userOneToken}`);
    expect(listAfterCancel.body.events[0]?.seatsAvailable).toBe(8);

    // Advance clock past event start -> bookingTwo can no longer be cancelled
    setNow(new Date('2027-05-01T20:00:01.000Z'));
    const lateCancel = await request(app)
      .post(`/api/bookings/${bookingTwoId}/cancel`)
      .set('Authorization', `Bearer ${userOneToken}`);
    expect(lateCancel.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(lateCancel.body.error.code).toBe(ERROR_CODES.PAST_EVENT);
  });

  it('prevents overselling and double-seat-refunds under concurrent booking and cancellation bursts', async () => {
    const { app, eventRepository, adminToken, userOneToken, userTwoToken } =
      buildBookingTestHarness();

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'RACE-04',
        name: 'VIP Showcase',
        venue: 'Main Stage',
        category: 'concert',
        startsAt: '2027-08-10T20:00:00.000Z',
        ticketPrice: 120,
        seatsAvailable: 4,
      });
    const eventId = eventRes.body.event.id as string;

    // Fire 10 simultaneous 1-ticket booking requests against only 4 available seats
    const tokens = [
      userOneToken,
      userTwoToken,
      userOneToken,
      userTwoToken,
      userOneToken,
      userTwoToken,
      userOneToken,
      userTwoToken,
      userOneToken,
      userTwoToken,
    ];
    const responses = await Promise.all(
      tokens.map((token) =>
        request(app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', `Bearer ${token}`)
          .send({ tickets: 1 }),
      ),
    );

    const succeeded = responses.filter((res) => res.status === HTTP_STATUS.CREATED);
    const rejected = responses.filter((res) => res.status === HTTP_STATUS.CONFLICT);

    expect(succeeded).toHaveLength(4);
    expect(rejected).toHaveLength(6);
    for (const res of rejected) {
      expect(res.body.error.code).toBe(ERROR_CODES.INSUFFICIENT_SEATS);
    }

    const updatedAfterBurst = await eventRepository.findById(eventId);
    expect(updatedAfterBurst?.seatsAvailable).toBe(0);

    // Fire two simultaneous cancel requests on the first confirmed booking owned by userOne
    const userOneBooking = succeeded.find(
      (res) => res.body.booking.userId === '11111111-1111-4111-8111-111111111111',
    );
    const targetBookingId = userOneBooking?.body.booking.id as string;

    const cancelBurst = await Promise.all([
      request(app)
        .post(`/api/bookings/${targetBookingId}/cancel`)
        .set('Authorization', `Bearer ${userOneToken}`),
      request(app)
        .post(`/api/bookings/${targetBookingId}/cancel`)
        .set('Authorization', `Bearer ${userOneToken}`),
    ]);

    const cancelOk = cancelBurst.filter((res) => res.status === HTTP_STATUS.OK);
    const cancelConflict = cancelBurst.filter((res) => res.status === HTTP_STATUS.CONFLICT);

    expect(cancelOk).toHaveLength(1);
    expect(cancelConflict).toHaveLength(1);

    const afterDoubleCancel = await eventRepository.findById(eventId);
    expect(afterDoubleCancel?.seatsAvailable).toBe(1);
  });
});
