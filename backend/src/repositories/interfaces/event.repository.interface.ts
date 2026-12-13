import type { Prisma } from '@prisma/client';

export interface EventRecord {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: Prisma.Decimal;
  seatsAvailable: number;
  createdAt: Date;
}

export interface CreateEventRecordInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface UpdateEventRecordInput {
  eventCode?: string | undefined;
  name?: string | undefined;
  venue?: string | undefined;
  category?: string | undefined;
  startsAt?: Date | undefined;
  ticketPrice?: number | undefined;
  seatsAvailable?: number | undefined;
}

export interface EventSearchFilters {
  name?: string | undefined;
  venue?: string | undefined;
  category?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
}

export interface IEventRepository {
  create(input: CreateEventRecordInput): Promise<EventRecord>;
  findById(id: string): Promise<EventRecord | null>;
  findByEventCode(eventCode: string): Promise<EventRecord | null>;
  findUpcoming(after: Date): Promise<EventRecord[]>;
  search(filters: EventSearchFilters): Promise<EventRecord[]>;
  update(id: string, input: UpdateEventRecordInput): Promise<EventRecord>;
  delete(id: string): Promise<void>;
  incrementSeats(id: string, seatsToAdd: number): Promise<EventRecord>;
}
