import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { parseSchema } from '../middlewares/validateRequest.js';
import type {
  CreateEventRecordInput,
  UpdateEventRecordInput,
} from '../repositories/interfaces/event.repository.interface.js';
import type { EventService } from '../services/event.service.js';
import { eventIdParamSchema, searchEventsQuerySchema } from '../validators/event.validator.js';

export class EventController {
  constructor(private readonly eventService: EventService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const event = await this.eventService.createEvent(req.body as CreateEventRecordInput);
    res.status(HTTP_STATUS.CREATED).json({ event });
  };

  listUpcoming = async (_req: Request, res: Response): Promise<void> => {
    const events = await this.eventService.listUpcomingEvents();
    res.status(HTTP_STATUS.OK).json({ events });
  };

  search = async (req: Request, res: Response): Promise<void> => {
    // Express 5 defines req.query as a read-only getter, so parse without mutating req.query.
    const filters = parseSchema(searchEventsQuerySchema, req.query, 'query');
    const events = await this.eventService.searchEvents(filters);
    res.status(HTTP_STATUS.OK).json({ events });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { id } = parseSchema(eventIdParamSchema, req.params, 'params');
    const event = await this.eventService.updateEvent(id, req.body as UpdateEventRecordInput);
    res.status(HTTP_STATUS.OK).json({ event });
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    const { id } = parseSchema(eventIdParamSchema, req.params, 'params');
    await this.eventService.deleteEvent(id);
    res.status(HTTP_STATUS.NO_CONTENT).send();
  };

  addSeats = async (req: Request, res: Response): Promise<void> => {
    const { id } = parseSchema(eventIdParamSchema, req.params, 'params');
    const { seats } = req.body as { seats: number };
    const event = await this.eventService.addSeats(id, seats);
    res.status(HTTP_STATUS.OK).json({ event });
  };
}
