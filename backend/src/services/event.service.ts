import { ERROR_CODES } from '../constants/errorCodes.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../errors/AppError.js';
import type {
  CreateEventRecordInput,
  EventRecord,
  EventSearchFilters,
  IEventRepository,
  UpdateEventRecordInput,
} from '../repositories/interfaces/event.repository.interface.js';

export interface PublicEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: Date;
}

export function toPublicEvent(record: EventRecord): PublicEvent {
  return {
    id: record.id,
    eventCode: record.eventCode,
    name: record.name,
    venue: record.venue,
    category: record.category,
    startsAt: record.startsAt,
    ticketPrice: Number(record.ticketPrice),
    seatsAvailable: record.seatsAvailable,
    createdAt: record.createdAt,
  };
}

export class EventService {
  constructor(
    private readonly eventRepository: IEventRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async createEvent(input: CreateEventRecordInput): Promise<PublicEvent> {
    const existing = await this.eventRepository.findByEventCode(input.eventCode);
    if (existing) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        ERROR_CODES.EVENT_CODE_ALREADY_EXISTS,
        `An event with code "${input.eventCode}" already exists.`,
      );
    }

    const created = await this.eventRepository.create(input);
    return toPublicEvent(created);
  }

  async listUpcomingEvents(): Promise<PublicEvent[]> {
    const records = await this.eventRepository.findUpcoming(this.clock());
    return records.map(toPublicEvent);
  }

  async searchEvents(filters: EventSearchFilters): Promise<PublicEvent[]> {
    const records = await this.eventRepository.search(filters);
    return records.map(toPublicEvent);
  }

  async updateEvent(id: string, input: UpdateEventRecordInput): Promise<PublicEvent> {
    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.EVENT_NOT_FOUND, 'Event not found.');
    }

    if (input.eventCode !== undefined) {
      const existingByCode = await this.eventRepository.findByEventCode(input.eventCode);
      if (existingByCode && existingByCode.id !== id) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          ERROR_CODES.EVENT_CODE_ALREADY_EXISTS,
          `An event with code "${input.eventCode}" already exists.`,
        );
      }
    }

    const updated = await this.eventRepository.update(id, input);
    return toPublicEvent(updated);
  }

  async deleteEvent(id: string): Promise<void> {
    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.EVENT_NOT_FOUND, 'Event not found.');
    }

    await this.eventRepository.delete(id);
  }

  async addSeats(id: string, seatsToAdd: number): Promise<PublicEvent> {
    if (!Number.isInteger(seatsToAdd) || seatsToAdd < 1) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        ERROR_CODES.VALIDATION_ERROR,
        'Seats to add must be a whole number of at least 1.',
      );
    }

    const existing = await this.eventRepository.findById(id);
    if (!existing) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.EVENT_NOT_FOUND, 'Event not found.');
    }

    const updated = await this.eventRepository.incrementSeats(id, seatsToAdd);
    return toPublicEvent(updated);
  }
}
