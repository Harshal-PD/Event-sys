import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { HTTP_STATUS } from '../../src/constants/httpStatus.js';
import type {
  EventRecord,
  IEventRepository,
} from '../../src/repositories/interfaces/event.repository.interface.js';
import { EventService } from '../../src/services/event.service.js';

const FIXED_NOW = new Date('2026-12-13T12:00:00.000Z');
const FUTURE_START = new Date('2027-02-15T19:00:00.000Z');

function createMockEventRecord(overrides: Partial<EventRecord> = {}): EventRecord {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    eventCode: 'CONF-2027',
    name: 'TypeScript Summit 2027',
    venue: 'Grand Hall',
    category: 'conference',
    startsAt: FUTURE_START,
    ticketPrice: new Prisma.Decimal('149.50'),
    seatsAvailable: 200,
    createdAt: FIXED_NOW,
    ...overrides,
  };
}

function createDependencies() {
  const eventRepository: IEventRepository = {
    create: vi.fn(),
    findById: vi.fn(),
    findByEventCode: vi.fn(),
    findUpcoming: vi.fn(),
    search: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    incrementSeats: vi.fn(),
  };

  const eventService = new EventService(eventRepository, () => FIXED_NOW);
  return { eventRepository, eventService };
}

describe('EventService', () => {
  describe('createEvent', () => {
    it('creates an event with unique eventCode and serializes ticketPrice as a number', async () => {
      const { eventRepository, eventService } = createDependencies();
      vi.mocked(eventRepository.findByEventCode).mockResolvedValue(null);
      vi.mocked(eventRepository.create).mockResolvedValue(createMockEventRecord());

      const created = await eventService.createEvent({
        eventCode: 'CONF-2027',
        name: 'TypeScript Summit 2027',
        venue: 'Grand Hall',
        category: 'conference',
        startsAt: FUTURE_START,
        ticketPrice: 149.5,
        seatsAvailable: 200,
      });

      expect(eventRepository.findByEventCode).toHaveBeenCalledWith('CONF-2027');
      expect(created.ticketPrice).toBe(149.5);
      expect(created.eventCode).toBe('CONF-2027');
    });

    it('rejects duplicate eventCode on create with 409 EVENT_CODE_ALREADY_EXISTS', async () => {
      const { eventRepository, eventService } = createDependencies();
      vi.mocked(eventRepository.findByEventCode).mockResolvedValue(createMockEventRecord());

      await expect(
        eventService.createEvent({
          eventCode: 'CONF-2027',
          name: 'Duplicate Code Event',
          venue: 'Arena',
          category: 'concert',
          startsAt: FUTURE_START,
          ticketPrice: 50,
          seatsAvailable: 100,
        }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.CONFLICT,
        code: ERROR_CODES.EVENT_CODE_ALREADY_EXISTS,
      });
      expect(eventRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('listUpcomingEvents & searchEvents', () => {
    it('queries upcoming events strictly after the injected clock timestamp', async () => {
      const { eventRepository, eventService } = createDependencies();
      vi.mocked(eventRepository.findUpcoming).mockResolvedValue([createMockEventRecord()]);

      const events = await eventService.listUpcomingEvents();

      expect(eventRepository.findUpcoming).toHaveBeenCalledWith(FIXED_NOW);
      expect(events).toHaveLength(1);
      expect(events[0]?.ticketPrice).toBe(149.5);
    });

    it('delegates search filters and serializes matching events', async () => {
      const { eventRepository, eventService } = createDependencies();
      vi.mocked(eventRepository.search).mockResolvedValue([createMockEventRecord()]);

      const events = await eventService.searchEvents({
        category: 'conference',
        minPrice: 100,
        maxPrice: 200,
      });

      expect(eventRepository.search).toHaveBeenCalledWith({
        category: 'conference',
        minPrice: 100,
        maxPrice: 200,
      });
      expect(events).toHaveLength(1);
    });
  });

  describe('updateEvent', () => {
    it('allows updating an event when keeping its own eventCode', async () => {
      const { eventRepository, eventService } = createDependencies();
      const existing = createMockEventRecord();
      vi.mocked(eventRepository.findById).mockResolvedValue(existing);
      vi.mocked(eventRepository.findByEventCode).mockResolvedValue(existing);
      vi.mocked(eventRepository.update).mockResolvedValue(
        createMockEventRecord({ venue: 'Updated Hall' }),
      );

      const updated = await eventService.updateEvent(existing.id, {
        eventCode: 'CONF-2027',
        venue: 'Updated Hall',
      });

      expect(updated.venue).toBe('Updated Hall');
    });

    it('rejects updating eventCode to one already used by another event with 409', async () => {
      const { eventRepository, eventService } = createDependencies();
      const target = createMockEventRecord();
      const otherEvent = createMockEventRecord({
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        eventCode: 'ROCK-2027',
      });
      vi.mocked(eventRepository.findById).mockResolvedValue(target);
      vi.mocked(eventRepository.findByEventCode).mockResolvedValue(otherEvent);

      await expect(
        eventService.updateEvent(target.id, { eventCode: 'ROCK-2027' }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.CONFLICT,
        code: ERROR_CODES.EVENT_CODE_ALREADY_EXISTS,
      });
      expect(eventRepository.update).not.toHaveBeenCalled();
    });

    it('throws 404 EVENT_NOT_FOUND when updating a non-existent event', async () => {
      const { eventRepository, eventService } = createDependencies();
      vi.mocked(eventRepository.findById).mockResolvedValue(null);

      await expect(
        eventService.updateEvent('cccccccc-cccc-4ccc-8ccc-cccccccccccc', { name: 'Nope' }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.NOT_FOUND,
        code: ERROR_CODES.EVENT_NOT_FOUND,
      });
    });
  });

  describe('deleteEvent & addSeats', () => {
    it('throws 404 EVENT_NOT_FOUND when deleting a non-existent event', async () => {
      const { eventRepository, eventService } = createDependencies();
      vi.mocked(eventRepository.findById).mockResolvedValue(null);

      await expect(
        eventService.deleteEvent('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.NOT_FOUND,
        code: ERROR_CODES.EVENT_NOT_FOUND,
      });
    });

    it('increments seatsAvailable when seats is a positive integer', async () => {
      const { eventRepository, eventService } = createDependencies();
      const existing = createMockEventRecord({ seatsAvailable: 200 });
      vi.mocked(eventRepository.findById).mockResolvedValue(existing);
      vi.mocked(eventRepository.incrementSeats).mockResolvedValue(
        createMockEventRecord({ seatsAvailable: 250 }),
      );

      const updated = await eventService.addSeats(existing.id, 50);

      expect(eventRepository.incrementSeats).toHaveBeenCalledWith(existing.id, 50);
      expect(updated.seatsAvailable).toBe(250);
    });

    it('rejects non-positive or non-integer seat additions in the service layer with 400', async () => {
      const { eventRepository, eventService } = createDependencies();

      await expect(
        eventService.addSeats('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 0),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
      });
      await expect(
        eventService.addSeats('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2.5),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
      });
      expect(eventRepository.incrementSeats).not.toHaveBeenCalled();
    });
  });
});
