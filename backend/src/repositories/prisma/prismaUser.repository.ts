import { Prisma, type PrismaClient } from '@prisma/client';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { AppError } from '../../errors/AppError.js';
import type {
  CreateUserInput,
  IUserRepository,
  UserRecord,
} from '../interfaces/user.repository.interface.js';

const PRISMA_UNIQUE_CONSTRAINT_CODE = 'P2002';

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    try {
      return await this.prisma.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
          role: input.role,
        },
      });
    } catch (error) {
      // Translate concurrent unique constraint violations into deterministic 409 conflicts.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === PRISMA_UNIQUE_CONSTRAINT_CODE
      ) {
        throw new AppError(
          HTTP_STATUS.CONFLICT,
          ERROR_CODES.EMAIL_ALREADY_EXISTS,
          'An account with this email already exists.',
          { cause: error },
        );
      }
      throw error;
    }
  }
}
