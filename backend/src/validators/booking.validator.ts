import { z } from 'zod';
import { uuidIdParamSchema } from './common.validator.js';

export const bookingIdParamSchema = uuidIdParamSchema;

export const bookTicketsSchema = z.object({
  tickets: z.number().int('must be a whole number').min(1, 'must be at least 1'),
});
