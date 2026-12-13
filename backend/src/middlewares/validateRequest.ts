import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../errors/AppError.js';
import { formatZodIssues } from '../utils/formatZodIssues.js';

export function parseSchema<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
  fallbackPath = 'INPUT',
): z.output<TSchema> {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      ERROR_CODES.VALIDATION_ERROR,
      formatZodIssues(result.error.issues, fallbackPath),
    );
  }

  return result.data;
}

export function validateBody<TSchema extends z.ZodType>(schema: TSchema): RequestHandler {
  return (req, _res, next) => {
    req.body = parseSchema(schema, req.body ?? {}, 'body');
    next();
  };
}
