import { BookingStatus, type PrismaClient } from '@prisma/client';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { AppError } from '../../errors/AppError.js';
import type {
  AtomicBookTicketsInput,
  AtomicCancelBookingInput,
  BookingWithEventRecord,
  IBookingRepository,
} from '../interfaces/booking.repository.interface.js';

export class PrismaBookingRepository implements IBookingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createBookingAtomically(input: AtomicBookTicketsInput): Promise<BookingWithEventRecord> {
    return this.prisma.$transaction(async (tx) => {
      // Atomic conditional decrement relies on PostgreSQL row-level UPDATE locks to prevent overselling.
      const updatedRows = await tx.$executeRaw`
        UPDATE "events"
        SET "seats_available" = "seats_available" - ${input.tickets}
        WHERE "id" = ${input.eventId}::uuid
          AND "seats_available" >= ${input.tickets}
          AND "starts_at" > ${input.now}
      `;

      if (updatedRows === 0) {
        const event = await tx.event.findUnique({ where: { id: input.eventId } });
        if (!event) {
          throw new AppError(
            HTTP_STATUS.NOT_FOUND,
            ERROR_CODES.EVENT_NOT_FOUND,
            'Event not found.',
          );
        }
        if (event.startsAt.getTime() <= input.now.getTime()) {
          throw new AppError(
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.PAST_EVENT,
            'Cannot book tickets for an event that has already started.',
          );
        }
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          ERROR_CODES.INSUFFICIENT_SEATS,
          'Not enough seats available for this event.',
        );
      }

      const event = await tx.event.findUniqueOrThrow({ where: { id: input.eventId } });
      const totalPrice = event.ticketPrice.mul(input.tickets);

      return tx.booking.create({
        data: {
          userId: input.userId,
          eventId: input.eventId,
          tickets: input.tickets,
          totalPrice,
          bookedAt: input.now,
          status: BookingStatus.confirmed,
          cancelledAt: null,
        },
        include: {
          event: true,
        },
      });
    });
  }

  async findByIdWithEvent(id: string): Promise<BookingWithEventRecord | null> {
    return this.prisma.booking.findUnique({
      where: { id },
      include: { event: true },
    });
  }

  async findByUserId(userId: string): Promise<BookingWithEventRecord[]> {
    return this.prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { bookedAt: 'desc' },
    });
  }

  async cancelBookingAtomically(input: AtomicCancelBookingInput): Promise<BookingWithEventRecord> {
    return this.prisma.$transaction(async (tx) => {
      // Guard status transition atomically so concurrent cancel calls can never refund seats twice.
      const updatedBookings = await tx.$executeRaw`
        UPDATE "bookings" AS b
        SET "status" = ${BookingStatus.cancelled}::"BookingStatus",
            "cancelled_at" = ${input.now}
        FROM "events" AS e
        WHERE b."id" = ${input.bookingId}::uuid
          AND b."user_id" = ${input.requesterId}::uuid
          AND b."status" = ${BookingStatus.confirmed}::"BookingStatus"
          AND e."id" = b."event_id"
          AND e."starts_at" > ${input.now}
      `;

      if (updatedBookings === 0) {
        const booking = await tx.booking.findUnique({
          where: { id: input.bookingId },
          include: { event: true },
        });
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
        throw new AppError(
          HTTP_STATUS.BAD_REQUEST,
          ERROR_CODES.PAST_EVENT,
          'Cannot cancel a booking after the event has started.',
        );
      }

      const cancelled = await tx.booking.findUniqueOrThrow({ where: { id: input.bookingId } });

      await tx.$executeRaw`
        UPDATE "events"
        SET "seats_available" = "seats_available" + ${cancelled.tickets}
        WHERE "id" = ${cancelled.eventId}::uuid
      `;

      return tx.booking.findUniqueOrThrow({
        where: { id: input.bookingId },
        include: { event: true },
      });
    });
  }
}
