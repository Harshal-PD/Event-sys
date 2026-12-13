import type { RequestHandler } from 'express';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../errors/AppError.js';
import type { ITokenService } from '../services/token.service.js';
import '../types/auth.types.js';

const BEARER_PREFIX = 'Bearer ';

function extractBearerToken(authorizationHeader?: string): string {
  if (!authorizationHeader || !authorizationHeader.startsWith(BEARER_PREFIX)) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      ERROR_CODES.UNAUTHORIZED,
      'Authentication token is required.',
    );
  }

  const token = authorizationHeader.slice(BEARER_PREFIX.length).trim();
  if (!token) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      ERROR_CODES.UNAUTHORIZED,
      'Authentication token is required.',
    );
  }

  return token;
}

export function createAuthenticateMiddleware(tokenService: ITokenService): RequestHandler {
  return (req, _res, next) => {
    const token = extractBearerToken(req.header('Authorization'));
    const payload = tokenService.verify(token);

    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
    };

    next();
  };
}
