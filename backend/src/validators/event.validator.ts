import { z } from 'zod';
import { uuidIdParamSchema } from './common.validator.js';

const EVENT_CONSTRAINTS = {
  MAX_CODE_LENGTH: 64,
  MAX_NAME_LENGTH: 200,
  MAX_VENUE_LENGTH: 200,
  MAX_CATEGORY_LENGTH: 80,
} as const;

const isoDateStringSchema = z
  .string()
  .trim()
  .min(1, 'is required')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'must be a valid ISO 8601 date or date-time')
  .transform((value) => new Date(value));

export const eventIdParamSchema = uuidIdParamSchema;

export const createEventSchema = z.object({
  eventCode: z.string().trim().min(1, 'is required').max(EVENT_CONSTRAINTS.MAX_CODE_LENGTH),
  name: z.string().trim().min(1, 'is required').max(EVENT_CONSTRAINTS.MAX_NAME_LENGTH),
  venue: z.string().trim().min(1, 'is required').max(EVENT_CONSTRAINTS.MAX_VENUE_LENGTH),
  category: z.string().trim().min(1, 'is required').max(EVENT_CONSTRAINTS.MAX_CATEGORY_LENGTH),
  startsAt: isoDateStringSchema,
  ticketPrice: z.number().finite().min(0, 'must be >= 0'),
  seatsAvailable: z.number().int('must be a whole number').min(0, 'must be >= 0'),
});

export const updateEventSchema = createEventSchema
  .partial()
  .refine((payload) => Object.keys(payload).length > 0, {
    message: 'At least one field must be provided to update an event',
  });

export const addSeatsSchema = z.object({
  seats: z.number().int('must be a whole number').min(1, 'must be at least 1'),
});

const optionalTrimmedString = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined));

const optionalQueryNumber = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? Number(val) : undefined))
  .refine((val) => val === undefined || (Number.isFinite(val) && val >= 0), {
    message: 'must be a non-negative number',
  });

const optionalQueryDate = z
  .string()
  .trim()
  .optional()
  .refine((val) => !val || !Number.isNaN(Date.parse(val)), {
    message: 'must be a valid ISO 8601 date or date-time',
  })
  .transform((val) => (val && val.length > 0 ? new Date(val) : undefined));

export const searchEventsQuerySchema = z
  .object({
    name: optionalTrimmedString,
    venue: optionalTrimmedString,
    category: optionalTrimmedString,
    startDate: optionalQueryDate,
    endDate: optionalQueryDate,
    minPrice: optionalQueryNumber,
    maxPrice: optionalQueryNumber,
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    message: 'minPrice cannot be greater than maxPrice',
    path: ['minPrice'],
  })
  .refine(
    (q) =>
      q.startDate === undefined ||
      q.endDate === undefined ||
      q.startDate.getTime() <= q.endDate.getTime(),
    {
      message: 'startDate cannot be after endDate',
      path: ['startDate'],
    },
  );
