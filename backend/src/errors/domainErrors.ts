import { ERROR_CODES } from '../constants/errorCodes.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from './AppError.js';

export const domainErrors = {
  eventNotFound: (cause?: unknown) =>
    new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.EVENT_NOT_FOUND, 'Event not found.', {
      cause,
    }),

  pastEventBooking: () =>
    new AppError(
      HTTP_STATUS.BAD_REQUEST,
      ERROR_CODES.PAST_EVENT,
      'Cannot book tickets for an event that has already started.',
    ),

  insufficientSeats: () =>
    new AppError(
      HTTP_STATUS.CONFLICT,
      ERROR_CODES.INSUFFICIENT_SEATS,
      'Not enough seats available for this event.',
    ),

  bookingNotFound: () =>
    new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.'),

  bookingCancelForbidden: () =>
    new AppError(
      HTTP_STATUS.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
      'You can only cancel your own bookings.',
    ),

  bookingAlreadyCancelled: () =>
    new AppError(
      HTTP_STATUS.CONFLICT,
      ERROR_CODES.BOOKING_ALREADY_CANCELLED,
      'Booking has already been cancelled.',
    ),

  pastEventCancellation: () =>
    new AppError(
      HTTP_STATUS.BAD_REQUEST,
      ERROR_CODES.PAST_EVENT,
      'Cannot cancel a booking after the event has started.',
    ),
} as const;
