import { Role } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { HTTP_STATUS } from '../../src/constants/httpStatus.js';
import { AppError } from '../../src/errors/AppError.js';
import type {
  IUserRepository,
  UserRecord,
} from '../../src/repositories/interfaces/user.repository.interface.js';
import { AuthService } from '../../src/services/auth.service.js';
import {
  BcryptPasswordService,
  type IPasswordService,
} from '../../src/services/password.service.js';
import { JwtTokenService, type ITokenService } from '../../src/services/token.service.js';

const SAMPLE_DATE = new Date('2026-12-13T10:00:00.000Z');
const TEST_JWT_SECRET = 'unit-test-jwt-secret-at-least-32-characters-long';

function createMockUser(overrides: Partial<UserRecord> = {}): UserRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Alice Example',
    email: 'alice@example.com',
    passwordHash: '$2b$04$hashedPasswordValue',
    role: Role.user,
    createdAt: SAMPLE_DATE,
    ...overrides,
  };
}

describe('BcryptPasswordService', () => {
  it('hashes a plaintext password and verifies matching vs non-matching candidates', async () => {
    // Low salt rounds keep unit tests fast while exercising real bcrypt behavior.
    const passwordService = new BcryptPasswordService(4);
    const hash = await passwordService.hash('CorrectHorseBattery1!');

    expect(hash).not.toBe('CorrectHorseBattery1!');
    await expect(passwordService.compare('CorrectHorseBattery1!', hash)).resolves.toBe(true);
    await expect(passwordService.compare('WrongPassword1!', hash)).resolves.toBe(false);
  });
});

describe('JwtTokenService', () => {
  it('signs and verifies a JWT containing user id, email, and role', () => {
    const tokenService = new JwtTokenService(TEST_JWT_SECRET, '1h');
    const token = tokenService.sign({
      sub: '11111111-1111-4111-8111-111111111111',
      email: 'alice@example.com',
      role: Role.user,
    });

    const decoded = tokenService.verify(token);

    expect(decoded).toEqual({
      sub: '11111111-1111-4111-8111-111111111111',
      email: 'alice@example.com',
      role: Role.user,
    });
  });

  it('throws 401 UNAUTHORIZED AppError when token is malformed or signed with another secret', () => {
    const tokenService = new JwtTokenService(TEST_JWT_SECRET, '1h');
    const attackerService = new JwtTokenService(
      'different-secret-key-at-least-32-characters-long',
      '1h',
    );
    const forgedToken = attackerService.sign({
      sub: '11111111-1111-4111-8111-111111111111',
      email: 'alice@example.com',
      role: Role.admin,
    });

    expect(() => tokenService.verify('not-a-jwt')).toThrowError(AppError);

    try {
      tokenService.verify(forgedToken);
      expect.fail('Expected forged token verification to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).statusCode).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect((error as AppError).code).toBe(ERROR_CODES.UNAUTHORIZED);
    }
  });
});

describe('AuthService', () => {
  function createDependencies() {
    const userRepository: IUserRepository = {
      findByEmail: vi.fn(),
      findById: vi.fn(),
      create: vi.fn(),
    };
    const passwordService: IPasswordService = {
      hash: vi.fn().mockResolvedValue('hashed-password'),
      compare: vi.fn(),
    };
    const tokenService: ITokenService = {
      sign: vi.fn().mockReturnValue('signed-jwt-token'),
      verify: vi.fn(),
    };
    const authService = new AuthService(userRepository, passwordService, tokenService);

    return { userRepository, passwordService, tokenService, authService };
  }

  describe('register', () => {
    it('hashes password, forces Role.user, and returns token + sanitized user', async () => {
      const { userRepository, passwordService, tokenService, authService } = createDependencies();
      vi.mocked(userRepository.findByEmail).mockResolvedValue(null);
      vi.mocked(userRepository.create).mockResolvedValue(
        createMockUser({ passwordHash: 'hashed-password' }),
      );

      const result = await authService.register({
        name: 'Alice Example',
        email: 'alice@example.com',
        password: 'StrongPassword123!',
      });

      expect(userRepository.findByEmail).toHaveBeenCalledWith('alice@example.com');
      expect(passwordService.hash).toHaveBeenCalledWith('StrongPassword123!');
      expect(userRepository.create).toHaveBeenCalledWith({
        name: 'Alice Example',
        email: 'alice@example.com',
        passwordHash: 'hashed-password',
        role: Role.user,
      });
      expect(tokenService.sign).toHaveBeenCalledWith({
        sub: '11111111-1111-4111-8111-111111111111',
        email: 'alice@example.com',
        role: Role.user,
      });
      expect(result).toEqual({
        token: 'signed-jwt-token',
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Alice Example',
          email: 'alice@example.com',
          role: Role.user,
          createdAt: SAMPLE_DATE,
        },
      });
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('throws 409 EMAIL_ALREADY_EXISTS when email is already registered', async () => {
      const { userRepository, passwordService, authService } = createDependencies();
      vi.mocked(userRepository.findByEmail).mockResolvedValue(createMockUser());

      await expect(
        authService.register({
          name: 'Alice Example',
          email: 'alice@example.com',
          password: 'StrongPassword123!',
        }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.CONFLICT,
        code: ERROR_CODES.EMAIL_ALREADY_EXISTS,
      });
      expect(passwordService.hash).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('verifies password and issues a JWT preserving the stored user or admin role', async () => {
      const { userRepository, passwordService, tokenService, authService } = createDependencies();
      const seededAdmin = createMockUser({
        id: '99999999-9999-4999-8999-999999999999',
        name: 'System Admin',
        email: 'admin@eventsys.local',
        role: Role.admin,
      });
      vi.mocked(userRepository.findByEmail).mockResolvedValue(seededAdmin);
      vi.mocked(passwordService.compare).mockResolvedValue(true);

      const result = await authService.login({
        email: 'admin@eventsys.local',
        password: 'AdminPassword123!',
      });

      expect(passwordService.compare).toHaveBeenCalledWith(
        'AdminPassword123!',
        seededAdmin.passwordHash,
      );
      expect(tokenService.sign).toHaveBeenCalledWith({
        sub: seededAdmin.id,
        email: seededAdmin.email,
        role: Role.admin,
      });
      expect(result.user.role).toBe(Role.admin);
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('throws 401 INVALID_CREDENTIALS when email is not found', async () => {
      const { userRepository, authService } = createDependencies();
      vi.mocked(userRepository.findByEmail).mockResolvedValue(null);

      await expect(
        authService.login({
          email: 'missing@example.com',
          password: 'SomePassword123!',
        }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.UNAUTHORIZED,
        code: ERROR_CODES.INVALID_CREDENTIALS,
      });
    });

    it('throws 401 INVALID_CREDENTIALS when password does not match', async () => {
      const { userRepository, passwordService, authService } = createDependencies();
      vi.mocked(userRepository.findByEmail).mockResolvedValue(createMockUser());
      vi.mocked(passwordService.compare).mockResolvedValue(false);

      await expect(
        authService.login({
          email: 'alice@example.com',
          password: 'WrongPassword123!',
        }),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.UNAUTHORIZED,
        code: ERROR_CODES.INVALID_CREDENTIALS,
      });
    });
  });
});
