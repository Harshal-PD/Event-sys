import { Router, type RequestHandler } from 'express';
import type { BookingController } from '../controllers/booking.controller.js';

export interface BookingRouterDependencies {
  bookingController: BookingController;
  authenticate: RequestHandler;
}

export function createBookingRouter({
  bookingController,
  authenticate,
}: BookingRouterDependencies): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/me', bookingController.listMine);
  router.post('/:id/cancel', bookingController.cancel);

  return router;
}
