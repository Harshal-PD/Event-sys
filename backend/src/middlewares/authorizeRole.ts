import type { Role } from '@prisma/client';
import type { RequestHandler } from 'express';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../errors/AppError.js';
import '../types/auth.types.js';

export function authorizeRoles(...allowedRoles: readonly Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      throw new AppError(
        HTTP_STATUS.UNAUTHORIZED,
        ERROR_CODES.UNAUTHORIZED,
        'Authentication token is required.',
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(
        HTTP_STATUS.FORBIDDEN,
        ERROR_CODES.FORBIDDEN,
        'Insufficient permissions to perform this action.',
      );
    }

    next();
  };
}
