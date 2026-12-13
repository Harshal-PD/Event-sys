import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type {
  CreateEventRecordInput,
  EventRecord,
  EventSearchFilters,
  IEventRepository,
  UpdateEventRecordInput,
} from '../../src/repositories/interfaces/event.repository.interface.js';
import type {
  CreateUserInput,
  IUserRepository,
  UserRecord,
} from '../../src/repositories/interfaces/user.repository.interface.js';

const DEFAULT_CREATED_AT = new Date('2026-12-13T12:00:00.000Z');

export class InMemoryUserRepository implements IUserRepository {
  private readonly users = new Map<string, UserRecord>();

  seed(user: UserRecord): void {
    this.users.set(user.id, user);
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) {
        return user;
      }
    }
    return null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    const record: UserRecord = {
      id: randomUUID(),
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt: DEFAULT_CREATED_AT,
    };
    this.users.set(record.id, record);
    return record;
  }
}

export class InMemoryEventRepository implements IEventRepository {
  private readonly events = new Map<string, EventRecord>();

  seed(event: EventRecord): void {
    this.events.set(event.id, event);
  }

  getMap(): Map<string, EventRecord> {
    return this.events;
  }

  async create(input: CreateEventRecordInput): Promise<EventRecord> {
    const record: EventRecord = {
      id: randomUUID(),
      eventCode: input.eventCode,
      name: input.name,
      venue: input.venue,
      category: input.category,
      startsAt: input.startsAt,
      ticketPrice: new Prisma.Decimal(input.ticketPrice.toFixed(2)),
      seatsAvailable: input.seatsAvailable,
      createdAt: DEFAULT_CREATED_AT,
    };
    this.events.set(record.id, record);
    return record;
  }

  async findById(id: string): Promise<EventRecord | null> {
    return this.events.get(id) ?? null;
  }

  async findByEventCode(eventCode: string): Promise<EventRecord | null> {
    for (const event of this.events.values()) {
      if (event.eventCode === eventCode) {
        return event;
      }
    }
    return null;
  }

  async findUpcoming(after: Date): Promise<EventRecord[]> {
    return [...this.events.values()]
      .filter((event) => event.startsAt.getTime() > after.getTime())
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async search(filters: EventSearchFilters): Promise<EventRecord[]> {
    return [...this.events.values()]
      .filter((event) => {
        if (filters.name && !event.name.toLowerCase().includes(filters.name.toLowerCase())) {
          return false;
        }
        if (filters.venue && !event.venue.toLowerCase().includes(filters.venue.toLowerCase())) {
          return false;
        }
        if (filters.category && event.category.toLowerCase() !== filters.category.toLowerCase()) {
          return false;
        }
        if (filters.startDate && event.startsAt.getTime() < filters.startDate.getTime()) {
          return false;
        }
        if (filters.endDate && event.startsAt.getTime() > filters.endDate.getTime()) {
          return false;
        }
        const price = Number(event.ticketPrice);
        if (filters.minPrice !== undefined && price < filters.minPrice) {
          return false;
        }
        if (filters.maxPrice !== undefined && price > filters.maxPrice) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async update(id: string, input: UpdateEventRecordInput): Promise<EventRecord> {
    const existing = this.events.get(id);
    if (!existing) {
      throw new Error('Event not found');
    }
    const updated: EventRecord = {
      ...existing,
      ...(input.eventCode !== undefined ? { eventCode: input.eventCode } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.venue !== undefined ? { venue: input.venue } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
      ...(input.ticketPrice !== undefined
        ? { ticketPrice: new Prisma.Decimal(input.ticketPrice.toFixed(2)) }
        : {}),
      ...(input.seatsAvailable !== undefined ? { seatsAvailable: input.seatsAvailable } : {}),
    };
    this.events.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<void> {
    this.events.delete(id);
  }

  async incrementSeats(id: string, seatsToAdd: number): Promise<EventRecord> {
    const existing = this.events.get(id);
    if (!existing) {
      throw new Error('Event not found');
    }
    const updated: EventRecord = {
      ...existing,
      seatsAvailable: existing.seatsAvailable + seatsToAdd,
    };
    this.events.set(id, updated);
    return updated;
  }
}
