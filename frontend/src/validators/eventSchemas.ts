import { z } from 'zod';

const EVENT_FORM_LIMITS = {
  MAX_CODE: 64,
  MAX_NAME: 200,
  MAX_VENUE: 200,
  MAX_CATEGORY: 80,
} as const;

export const eventFormSchema = z.object({
  eventCode: z
    .string()
    .trim()
    .min(1, 'Event code is required')
    .max(EVENT_FORM_LIMITS.MAX_CODE, 'Event code is too long'),
  name: z
    .string()
    .trim()
    .min(1, 'Event name is required')
    .max(EVENT_FORM_LIMITS.MAX_NAME, 'Event name is too long'),
  venue: z
    .string()
    .trim()
    .min(1, 'Venue is required')
    .max(EVENT_FORM_LIMITS.MAX_VENUE, 'Venue is too long'),
  category: z
    .string()
    .trim()
    .min(1, 'Category is required')
    .max(EVENT_FORM_LIMITS.MAX_CATEGORY, 'Category is too long'),
  startsAt: z
    .string()
    .trim()
    .min(1, 'Date & time is required')
    .refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a valid date and time'),
  ticketPrice: z
    .number({ message: 'Ticket price must be a valid number' })
    .finite()
    .min(0, 'Ticket price must be >= 0'),
  seatsAvailable: z
    .number({ message: 'Seats available must be a whole number' })
    .int('Seats available must be a whole number')
    .min(0, 'Seats available must be >= 0'),
});

export type EventFormValues = z.infer<typeof eventFormSchema>;

export const addSeatsFormSchema = z.object({
  seats: z
    .number({ message: 'Enter a whole number of seats' })
    .int('Seats must be a whole number')
    .min(1, 'Add at least 1 seat'),
});

export type AddSeatsFormValues = z.infer<typeof addSeatsFormSchema>;
