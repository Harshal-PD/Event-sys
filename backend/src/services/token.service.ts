import { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../errors/AppError.js';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: Role;
}

export interface ITokenService {
  sign(payload: AuthTokenPayload): string;
  verify(token: string): AuthTokenPayload;
}

const tokenPayloadSchema = z.object({
  sub: z.string().min(1),
  email: z.string().min(1),
  role: z.enum([Role.user, Role.admin]),
});

export class JwtTokenService implements ITokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
  ) {}

  sign(payload: AuthTokenPayload): string {
    return jwt.sign(payload, this.secret, {
      expiresIn: this.expiresIn as jwt.SignOptions['expiresIn'],
    });
  }

  verify(token: string): AuthTokenPayload {
    try {
      const decoded = jwt.verify(token, this.secret);
      const parsed = tokenPayloadSchema.safeParse(decoded);

      if (!parsed.success) {
        throw new AppError(
          HTTP_STATUS.UNAUTHORIZED,
          ERROR_CODES.UNAUTHORIZED,
          'Invalid authentication token payload.',
        );
      }

      return parsed.data;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError(
        HTTP_STATUS.UNAUTHORIZED,
        ERROR_CODES.UNAUTHORIZED,
        'Invalid or expired authentication token.',
        { cause: error },
      );
    }
  }
}
