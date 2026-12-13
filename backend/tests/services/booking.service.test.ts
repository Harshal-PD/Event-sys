import { BookingStatus, Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { HTTP_STATUS } from '../../src/constants/httpStatus.js';
import type {
  BookingWithEventRecord,
  IBookingRepository,
} from '../../src/repositories/interfaces/booking.repository.interface.js';
import type {
  EventRecord,
  IEventRepository,
} from '../../src/repositories/interfaces/event.repository.interface.js';
import { BookingService } from '../../src/services/booking.service.js';

const FIXED_NOW = new Date('2026-12-13T12:00:00.000Z');
const FUTURE_START = new Date('2027-03-01T18:00:00.000Z');
const PAST_START = new Date('2026-12-01T18:00:00.000Z');

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const EVENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOOKING_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function createMockEvent(overrides: Partial<EventRecord> = {}): EventRecord {
  return {
    id: EVENT_ID,
    eventCode: 'CONCERT-01',
    name: 'Symphony Night',
    venue: 'Philharmonic Hall',
    category: 'concert',
    startsAt: FUTURE_START,
    ticketPrice: new Prisma.Decimal('49.95'),
    seatsAvailable: 10,
    createdAt: FIXED_NOW,
    ...overrides,
  };
}

function createMockBooking(
  overrides: Partial<BookingWithEventRecord> = {},
): BookingWithEventRecord {
  const event = createMockEvent();
  return {
    id: BOOKING_ID,
    userId: OWNER_ID,
    eventId: EVENT_ID,
    tickets: 2,
    totalPrice: new Prisma.Decimal('99.90'),
    bookedAt: FIXED_NOW,
    status: BookingStatus.confirmed,
    cancelledAt: null,
    event,
    ...overrides,
  };
}

function createDependencies() {
  const eventRepository: IEventRepository = {
    create: vi.fn(),
    findById: vi.fn(),
    findByEventCode: vi.fn(),
    findUpcoming: vi.fn(),
    search: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    incrementSeats: vi.fn(),
  };

  const bookingRepository: IBookingRepository = {
    createBookingAtomically: vi.fn(),
    findByIdWithEvent: vi.fn(),
    findByUserId: vi.fn(),
    cancelBookingAtomically: vi.fn(),
  };

  const bookingService = new BookingService(bookingRepository, eventRepository, () => FIXED_NOW);
  return { eventRepository, bookingRepository, bookingService };
}

describe('BookingService', () => {
  describe('bookTickets', () => {
    it('books tickets for an upcoming event and snapshots totalPrice = ticketPrice * tickets', async () => {
      const { eventRepository, bookingRepository, bookingService } = createDependencies();
      vi.mocked(eventRepository.findById).mockResolvedValue(
        createMockEvent({ seatsAvailable: 10 }),
      );
      vi.mocked(bookingRepository.createBookingAtomically).mockResolvedValue(
        createMockBooking({
          tickets: 3,
          totalPrice: new Prisma.Decimal('149.85'),
        }),
      );

      const booking = await bookingService.bookTickets({
        userId: OWNER_ID,
        eventId: EVENT_ID,
        tickets: 3,
      });

      expect(bookingRepository.createBookingAtomically).toHaveBeenCalledWith({
        userId: OWNER_ID,
        eventId: EVENT_ID,
        tickets: 3,
        now: FIXED_NOW,
      });
      expect(booking.tickets).toBe(3);
      expect(booking.totalPrice).toBe(149.85);
      expect(booking.status).toBe(BookingStatus.confirmed);
    });

    it('rejects non-integer or < 1 ticket counts with 400 VALIDATION_ERROR without touching seats', async () => {
      const { bookingRepository, bookingService } = createDependencies();

      await expect(
        bookingService.bookTickets({ userId: OWNER_ID, eventId: EVENT_ID, tickets: 0 }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
      });

      await expect(
        bookingService.bookTickets({ userId: OWNER_ID, eventId: EVENT_ID, tickets: 1.5 }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
      });

      expect(bookingRepository.createBookingAtomically).not.toHaveBeenCalled();
    });

    it('rejects when tickets exceed seatsAvailable with 409 INSUFFICIENT_SEATS without touching seats', async () => {
      const { eventRepository, bookingRepository, bookingService } = createDependencies();
      vi.mocked(eventRepository.findById).mockResolvedValue(createMockEvent({ seatsAvailable: 2 }));

      await expect(
        bookingService.bookTickets({ userId: OWNER_ID, eventId: EVENT_ID, tickets: 3 }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.CONFLICT,
        code: ERROR_CODES.INSUFFICIENT_SEATS,
      });

      expect(bookingRepository.createBookingAtomically).not.toHaveBeenCalled();
    });

    it('rejects booking a past or already-started event with 400 PAST_EVENT', async () => {
      const { eventRepository, bookingRepository, bookingService } = createDependencies();
      vi.mocked(eventRepository.findById).mockResolvedValue(
        createMockEvent({ startsAt: PAST_START }),
      );

      await expect(
        bookingService.bookTickets({ userId: OWNER_ID, eventId: EVENT_ID, tickets: 1 }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.PAST_EVENT,
      });

      expect(bookingRepository.createBookingAtomically).not.toHaveBeenCalled();
    });

    it('throws 404 EVENT_NOT_FOUND when the target event does not exist', async () => {
      const { eventRepository, bookingService } = createDependencies();
      vi.mocked(eventRepository.findById).mockResolvedValue(null);

      await expect(
        bookingService.bookTickets({ userId: OWNER_ID, eventId: EVENT_ID, tickets: 1 }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.NOT_FOUND,
        code: ERROR_CODES.EVENT_NOT_FOUND,
      });
    });
  });

  describe('cancelBooking', () => {
    it('cancels a confirmed booking owned by requester before event start and returns updated booking', async () => {
      const { bookingRepository, bookingService } = createDependencies();
      const cancelledAt = FIXED_NOW;
      vi.mocked(bookingRepository.findByIdWithEvent).mockResolvedValue(createMockBooking());
      vi.mocked(bookingRepository.cancelBookingAtomically).mockResolvedValue(
        createMockBooking({
          status: BookingStatus.cancelled,
          cancelledAt,
        }),
      );

      const cancelled = await bookingService.cancelBooking({
        bookingId: BOOKING_ID,
        requesterId: OWNER_ID,
      });

      expect(bookingRepository.cancelBookingAtomically).toHaveBeenCalledWith({
        bookingId: BOOKING_ID,
        requesterId: OWNER_ID,
        now: FIXED_NOW,
      });
      expect(cancelled.status).toBe(BookingStatus.cancelled);
      expect(cancelled.cancelledAt).toEqual(cancelledAt);
    });

    it('rejects cancellation by a non-owner with 403 FORBIDDEN', async () => {
      const { bookingRepository, bookingService } = createDependencies();
      vi.mocked(bookingRepository.findByIdWithEvent).mockResolvedValue(createMockBooking());

      await expect(
        bookingService.cancelBooking({
          bookingId: BOOKING_ID,
          requesterId: OTHER_USER_ID,
        }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
      });
      expect(bookingRepository.cancelBookingAtomically).not.toHaveBeenCalled();
    });

    it('rejects cancelling twice with 409 BOOKING_ALREADY_CANCELLED', async () => {
      const { bookingRepository, bookingService } = createDependencies();
      vi.mocked(bookingRepository.findByIdWithEvent).mockResolvedValue(
        createMockBooking({
          status: BookingStatus.cancelled,
          cancelledAt: FIXED_NOW,
        }),
      );

      await expect(
        bookingService.cancelBooking({
          bookingId: BOOKING_ID,
          requesterId: OWNER_ID,
        }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.CONFLICT,
        code: ERROR_CODES.BOOKING_ALREADY_CANCELLED,
      });
      expect(bookingRepository.cancelBookingAtomically).not.toHaveBeenCalled();
    });

    it('rejects cancelling after the event has started with 400 PAST_EVENT', async () => {
      const { bookingRepository, bookingService } = createDependencies();
      vi.mocked(bookingRepository.findByIdWithEvent).mockResolvedValue(
        createMockBooking({
          event: createMockEvent({ startsAt: PAST_START }),
        }),
      );

      await expect(
        bookingService.cancelBooking({
          bookingId: BOOKING_ID,
          requesterId: OWNER_ID,
        }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.PAST_EVENT,
      });
      expect(bookingRepository.cancelBookingAtomically).not.toHaveBeenCalled();
    });

    it('throws 404 BOOKING_NOT_FOUND when booking does not exist', async () => {
      const { bookingRepository, bookingService } = createDependencies();
      vi.mocked(bookingRepository.findByIdWithEvent).mockResolvedValue(null);

      await expect(
        bookingService.cancelBooking({
          bookingId: BOOKING_ID,
          requesterId: OWNER_ID,
        }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.NOT_FOUND,
        code: ERROR_CODES.BOOKING_NOT_FOUND,
      });
    });
  });
});
