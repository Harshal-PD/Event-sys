import { BookingStatus, type Prisma, type PrismaClient } from '@prisma/client';
import { domainErrors } from '../../errors/domainErrors.js';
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
        throw await this.resolveBookingFailure(tx, input.eventId, input.now);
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
        throw await this.resolveCancellationFailure(tx, input.bookingId, input.requesterId);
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

  private async resolveBookingFailure(
    tx: Prisma.TransactionClient,
    eventId: string,
    now: Date,
  ): Promise<Error> {
    const event = await tx.event.findUnique({ where: { id: eventId } });
    if (!event) {
      return domainErrors.eventNotFound();
    }
    if (event.startsAt.getTime() <= now.getTime()) {
      return domainErrors.pastEventBooking();
    }
    return domainErrors.insufficientSeats();
  }

  private async resolveCancellationFailure(
    tx: Prisma.TransactionClient,
    bookingId: string,
    requesterId: string,
  ): Promise<Error> {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });
    if (!booking) {
      return domainErrors.bookingNotFound();
    }
    if (booking.userId !== requesterId) {
      return domainErrors.bookingCancelForbidden();
    }
    if (booking.status !== BookingStatus.confirmed) {
      return domainErrors.bookingAlreadyCancelled();
    }
    return domainErrors.pastEventCancellation();
  }
}
