import { BookingStatus } from '@prisma/client';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../errors/AppError.js';
import { domainErrors } from '../errors/domainErrors.js';
import type {
  BookingWithEventRecord,
  IBookingRepository,
} from '../repositories/interfaces/booking.repository.interface.js';
import type { IEventRepository } from '../repositories/interfaces/event.repository.interface.js';

export interface BookTicketsInput {
  userId: string;
  eventId: string;
  tickets: number;
}

export interface CancelBookingInput {
  bookingId: string;
  requesterId: string;
}

export interface PublicBookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: number;
}

export interface PublicBooking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt: Date | null;
  event: PublicBookingEventSummary;
}

function toPublicBooking(record: BookingWithEventRecord): PublicBooking {
  return {
    id: record.id,
    userId: record.userId,
    eventId: record.eventId,
    tickets: record.tickets,
    totalPrice: Number(record.totalPrice),
    bookedAt: record.bookedAt,
    status: record.status,
    cancelledAt: record.cancelledAt,
    event: {
      id: record.event.id,
      eventCode: record.event.eventCode,
      name: record.event.name,
      venue: record.event.venue,
      category: record.event.category,
      startsAt: record.event.startsAt,
      ticketPrice: Number(record.event.ticketPrice),
    },
  };
}

export class BookingService {
  constructor(
    private readonly bookingRepository: IBookingRepository,
    private readonly eventRepository: IEventRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async bookTickets(input: BookTicketsInput): Promise<PublicBooking> {
    if (!Number.isInteger(input.tickets) || input.tickets < 1) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.VALIDATION_ERROR,
        'Tickets must be a whole number of at least 1.',
      );
    }

    const now = this.clock();
    const event = await this.eventRepository.findById(input.eventId);
    if (!event) {
      throw domainErrors.eventNotFound();
    }

    if (event.startsAt.getTime() <= now.getTime()) {
      throw domainErrors.pastEventBooking();
    }

    if (input.tickets > event.seatsAvailable) {
      throw domainErrors.insufficientSeats();
    }

    const booking = await this.bookingRepository.createBookingAtomically({
      userId: input.userId,
      eventId: input.eventId,
      tickets: input.tickets,
      now,
    });

    return toPublicBooking(booking);
  }

  async listUserBookings(userId: string): Promise<PublicBooking[]> {
    const records = await this.bookingRepository.findByUserId(userId);
    return records.map(toPublicBooking);
  }

  async cancelBooking(input: CancelBookingInput): Promise<PublicBooking> {
    const now = this.clock();
    const booking = await this.bookingRepository.findByIdWithEvent(input.bookingId);
    if (!booking) {
      throw domainErrors.bookingNotFound();
    }

    if (booking.userId !== input.requesterId) {
      throw domainErrors.bookingCancelForbidden();
    }

    if (booking.status !== BookingStatus.confirmed) {
      throw domainErrors.bookingAlreadyCancelled();
    }

    if (booking.event.startsAt.getTime() <= now.getTime()) {
      throw domainErrors.pastEventCancellation();
    }

    const cancelled = await this.bookingRepository.cancelBookingAtomically({
      bookingId: input.bookingId,
      requesterId: input.requesterId,
      now,
    });

    return toPublicBooking(cancelled);
  }
}
