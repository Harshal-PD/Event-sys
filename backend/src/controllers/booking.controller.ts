import type { Request, Response } from 'express';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../errors/AppError.js';
import { parseSchema } from '../middlewares/validateRequest.js';
import type { BookingService } from '../services/booking.service.js';
import { bookingIdParamSchema } from '../validators/booking.validator.js';
import { eventIdParamSchema } from '../validators/event.validator.js';

function requireAuthenticatedUserId(req: Request): string {
  if (!req.user) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      ERROR_CODES.UNAUTHORIZED,
      'Authentication token is required.',
    );
  }
  return req.user.id;
}

export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  book = async (req: Request, res: Response): Promise<void> => {
    const userId = requireAuthenticatedUserId(req);
    const { id: eventId } = parseSchema(eventIdParamSchema, req.params, 'params');
    const { tickets } = req.body as { tickets: number };

    const booking = await this.bookingService.bookTickets({
      userId,
      eventId,
      tickets,
    });

    res.status(HTTP_STATUS.CREATED).json({ booking });
  };

  listMine = async (req: Request, res: Response): Promise<void> => {
    const userId = requireAuthenticatedUserId(req);
    const bookings = await this.bookingService.listUserBookings(userId);
    res.status(HTTP_STATUS.OK).json({ bookings });
  };

  cancel = async (req: Request, res: Response): Promise<void> => {
    const requesterId = requireAuthenticatedUserId(req);
    const { id: bookingId } = parseSchema(bookingIdParamSchema, req.params, 'params');

    const booking = await this.bookingService.cancelBooking({
      bookingId,
      requesterId,
    });

    res.status(HTTP_STATUS.OK).json({ booking });
  };
}
