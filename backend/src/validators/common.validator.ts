import { z } from 'zod';

export const uuidIdParamSchema = z.object({
  id: z.uuid('must be a valid UUID'),
});
