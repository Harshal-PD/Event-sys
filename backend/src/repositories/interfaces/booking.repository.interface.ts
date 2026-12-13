import type { BookingStatus, Prisma } from '@prisma/client';
import type { EventRecord } from './event.repository.interface.js';

export interface BookingWithEventRecord {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: Prisma.Decimal;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt: Date | null;
  event: EventRecord;
}

export interface AtomicBookTicketsInput {
  userId: string;
  eventId: string;
  tickets: number;
  now: Date;
}

export interface AtomicCancelBookingInput {
  bookingId: string;
  requesterId: string;
  now: Date;
}

export interface IBookingRepository {
  createBookingAtomically(input: AtomicBookTicketsInput): Promise<BookingWithEventRecord>;
  findByIdWithEvent(id: string): Promise<BookingWithEventRecord | null>;
  findByUserId(userId: string): Promise<BookingWithEventRecord[]>;
  cancelBookingAtomically(input: AtomicCancelBookingInput): Promise<BookingWithEventRecord>;
}
