import { Role } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import type { BookingController } from '../controllers/booking.controller.js';
import type { EventController } from '../controllers/event.controller.js';
import { authorizeRoles } from '../middlewares/authorizeRole.js';
import { validateBody } from '../middlewares/validateRequest.js';
import { bookTicketsSchema } from '../validators/booking.validator.js';
import {
  addSeatsSchema,
  createEventSchema,
  updateEventSchema,
} from '../validators/event.validator.js';

export interface EventRouterDependencies {
  eventController: EventController;
  authenticate: RequestHandler;
  bookingController?: BookingController;
}

export function createEventRouter({
  eventController,
  authenticate,
  bookingController,
}: EventRouterDependencies): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/', eventController.listUpcoming);
  router.get('/search', eventController.search);

  router.post(
    '/',
    authorizeRoles(Role.admin),
    validateBody(createEventSchema),
    eventController.create,
  );
  router.put(
    '/:id',
    authorizeRoles(Role.admin),
    validateBody(updateEventSchema),
    eventController.update,
  );
  router.delete('/:id', authorizeRoles(Role.admin), eventController.delete);
  router.post(
    '/:id/add-seats',
    authorizeRoles(Role.admin),
    validateBody(addSeatsSchema),
    eventController.addSeats,
  );

  if (bookingController) {
    router.post('/:id/book', validateBody(bookTicketsSchema), bookingController.book);
  }

  return router;
}
