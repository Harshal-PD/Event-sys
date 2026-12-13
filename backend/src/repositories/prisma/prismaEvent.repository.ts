import { Prisma, type PrismaClient } from '@prisma/client';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { AppError } from '../../errors/AppError.js';
import {
  isPrismaRecordNotFoundError,
  isPrismaUniqueConstraintError,
} from '../../utils/prismaErrors.js';
import type {
  CreateEventRecordInput,
  EventRecord,
  EventSearchFilters,
  IEventRepository,
  UpdateEventRecordInput,
} from '../interfaces/event.repository.interface.js';

function toDecimal(amount: number): Prisma.Decimal {
  return new Prisma.Decimal(amount.toFixed(2));
}

export class PrismaEventRepository implements IEventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateEventRecordInput): Promise<EventRecord> {
    try {
      return await this.prisma.event.create({
        data: {
          eventCode: input.eventCode,
          name: input.name,
          venue: input.venue,
          category: input.category,
          startsAt: input.startsAt,
          ticketPrice: toDecimal(input.ticketPrice),
          seatsAvailable: input.seatsAvailable,
        },
      });
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          ERROR_CODES.EVENT_CODE_ALREADY_EXISTS,
          'An event with this event code already exists.',
          { cause: error },
        );
      }
      throw error;
    }
  }

  async findById(id: string): Promise<EventRecord | null> {
    return this.prisma.event.findUnique({ where: { id } });
  }

  async findByEventCode(eventCode: string): Promise<EventRecord | null> {
    return this.prisma.event.findUnique({ where: { eventCode } });
  }

  async findUpcoming(after: Date): Promise<EventRecord[]> {
    return this.prisma.event.findMany({
      where: {
        startsAt: { gt: after },
      },
      orderBy: { startsAt: 'asc' },
    });
  }

  async search(filters: EventSearchFilters): Promise<EventRecord[]> {
    const where: Prisma.EventWhereInput = {};

    if (filters.name) {
      where.name = { contains: filters.name, mode: 'insensitive' };
    }
    if (filters.venue) {
      where.venue = { contains: filters.venue, mode: 'insensitive' };
    }
    if (filters.category) {
      where.category = { equals: filters.category, mode: 'insensitive' };
    }
    if (filters.startDate || filters.endDate) {
      where.startsAt = {
        ...(filters.startDate ? { gte: filters.startDate } : {}),
        ...(filters.endDate ? { lte: filters.endDate } : {}),
      };
    }
    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      where.ticketPrice = {
        ...(filters.minPrice !== undefined ? { gte: toDecimal(filters.minPrice) } : {}),
        ...(filters.maxPrice !== undefined ? { lte: toDecimal(filters.maxPrice) } : {}),
      };
    }

    return this.prisma.event.findMany({
      where,
      orderBy: { startsAt: 'asc' },
    });
  }

  async update(id: string, input: UpdateEventRecordInput): Promise<EventRecord> {
    const data: Prisma.EventUpdateInput = {
      ...(input.eventCode !== undefined ? { eventCode: input.eventCode } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.venue !== undefined ? { venue: input.venue } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
      ...(input.ticketPrice !== undefined ? { ticketPrice: toDecimal(input.ticketPrice) } : {}),
      ...(input.seatsAvailable !== undefined ? { seatsAvailable: input.seatsAvailable } : {}),
    };

    try {
      return await this.prisma.event.update({
        where: { id },
        data,
      });
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          ERROR_CODES.EVENT_CODE_ALREADY_EXISTS,
          'An event with this event code already exists.',
          { cause: error },
        );
      }
      if (isPrismaRecordNotFoundError(error)) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.EVENT_NOT_FOUND, 'Event not found.', {
          cause: error,
        });
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.event.delete({ where: { id } });
    } catch (error) {
      if (isPrismaRecordNotFoundError(error)) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.EVENT_NOT_FOUND, 'Event not found.', {
          cause: error,
        });
      }
      throw error;
    }
  }

  async incrementSeats(id: string, seatsToAdd: number): Promise<EventRecord> {
    try {
      return await this.prisma.event.update({
        where: { id },
        data: {
          seatsAvailable: { increment: seatsToAdd },
        },
      });
    } catch (error) {
      if (isPrismaRecordNotFoundError(error)) {
        throw new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.EVENT_NOT_FOUND, 'Event not found.', {
          cause: error,
        });
      }
      throw error;
    }
  }
}
