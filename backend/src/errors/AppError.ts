import type { ErrorCode } from '../constants/errorCodes.js';
import type { HttpStatusCode } from '../constants/httpStatus.js';

export class AppError extends Error {
  public readonly statusCode: HttpStatusCode;
  public readonly code: ErrorCode;

  constructor(
    statusCode: HttpStatusCode,
    code: ErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}
