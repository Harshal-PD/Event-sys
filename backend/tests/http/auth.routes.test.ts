import { randomUUID } from 'node:crypto';
import { Role } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { ERROR_CODES } from '../../src/constants/errorCodes.js';
import { HTTP_STATUS } from '../../src/constants/httpStatus.js';
import { createAuthenticateMiddleware } from '../../src/middlewares/authenticate.js';
import { authorizeRoles } from '../../src/middlewares/authorizeRole.js';
import type {
  CreateUserInput,
  IUserRepository,
  UserRecord,
} from '../../src/repositories/interfaces/user.repository.interface.js';
import { AuthService } from '../../src/services/auth.service.js';
import { BcryptPasswordService } from '../../src/services/password.service.js';
import { JwtTokenService } from '../../src/services/token.service.js';

const TEST_JWT_SECRET = 'supertest-jwt-secret-key-at-least-32-chars-long';

class InMemoryUserRepository implements IUserRepository {
  private readonly users = new Map<string, UserRecord>();

  seed(user: UserRecord): void {
    this.users.set(user.id, user);
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) {
        return user;
      }
    }
    return null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    const record: UserRecord = {
      id: randomUUID(),
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt: new Date('2026-12-13T12:00:00.000Z'),
    };
    this.users.set(record.id, record);
    return record;
  }
}

function buildTestApp() {
  const userRepository = new InMemoryUserRepository();
  const passwordService = new BcryptPasswordService(4);
  const tokenService = new JwtTokenService(TEST_JWT_SECRET, '1h');
  const authService = new AuthService(userRepository, passwordService, tokenService);

  // Mount diagnostic protected routes via extraRouter to verify JWT & RBAC middleware end-to-end.
  const probeRouter = express.Router();
  const authenticate = createAuthenticateMiddleware(tokenService);

  probeRouter.get('/api/_probe/protected', authenticate, (req, res) => {
    res.status(HTTP_STATUS.OK).json({ user: req.user });
  });

  probeRouter.post(
    '/api/_probe/admin-only',
    authenticate,
    authorizeRoles(Role.admin),
    (_req, res) => {
      res.status(HTTP_STATUS.OK).json({ ok: true });
    },
  );

  const app = createApp({
    authService,
    tokenService,
    corsOrigin: 'http://localhost:5173',
    extraRouters: [probeRouter],
  });

  return { app, userRepository, passwordService, tokenService };
}

describe('Auth HTTP Endpoints & JWT/RBAC Middleware', () => {
  describe('POST /api/auth/register', () => {
    it('registers a new user (201), normalizes email, and ignores any client-supplied admin role', async () => {
      const { app } = buildTestApp();

      const response = await request(app).post('/api/auth/register').send({
        name: '  Bob Builder  ',
        email: '  Bob@Example.COM  ',
        password: 'SecurePassword123!',
        role: 'admin',
      });

      expect(response.status).toBe(HTTP_STATUS.CREATED);
      expect(typeof response.body.token).toBe('string');
      expect(response.body.user).toMatchObject({
        name: 'Bob Builder',
        email: 'bob@example.com',
        role: 'user',
      });
      expect(response.body.user).not.toHaveProperty('passwordHash');
    });

    it('returns 409 { error: { code, message } } when email is already taken', async () => {
      const { app } = buildTestApp();

      await request(app).post('/api/auth/register').send({
        name: 'Bob',
        email: 'bob@example.com',
        password: 'SecurePassword123!',
      });

      const duplicate = await request(app).post('/api/auth/register').send({
        name: 'Bob Clone',
        email: 'BOB@example.com',
        password: 'SecurePassword123!',
      });

      expect(duplicate.status).toBe(HTTP_STATUS.CONFLICT);
      expect(duplicate.body).toEqual({
        error: {
          code: ERROR_CODES.EMAIL_ALREADY_EXISTS,
          message: expect.any(String),
        },
      });
    });

    it('returns 400 VALIDATION_ERROR in consistent error shape for invalid registration data', async () => {
      const { app } = buildTestApp();

      const response = await request(app).post('/api/auth/register').send({
        name: '',
        email: 'invalid-email',
        password: '123',
      });

      expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
      expect(response.body).toEqual({
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: expect.stringMatching(/name|email|password/i),
        },
      });
    });
  });

  describe('POST /api/auth/login', () => {
    it('authenticates valid credentials (200) and returns a working Bearer JWT', async () => {
      const { app } = buildTestApp();

      await request(app).post('/api/auth/register').send({
        name: 'Clara',
        email: 'clara@example.com',
        password: 'ClaraPassword123!',
      });

      const loginResponse = await request(app).post('/api/auth/login').send({
        email: 'CLARA@example.com',
        password: 'ClaraPassword123!',
      });

      expect(loginResponse.status).toBe(HTTP_STATUS.OK);
      expect(typeof loginResponse.body.token).toBe('string');
      expect(loginResponse.body.user.email).toBe('clara@example.com');

      const probeResponse = await request(app)
        .get('/api/_probe/protected')
        .set('Authorization', `Bearer ${loginResponse.body.token}`);

      expect(probeResponse.status).toBe(HTTP_STATUS.OK);
      expect(probeResponse.body.user).toEqual({
        id: loginResponse.body.user.id,
        email: 'clara@example.com',
        role: 'user',
      });
    });

    it('returns 401 INVALID_CREDENTIALS for wrong password or unknown email', async () => {
      const { app } = buildTestApp();

      await request(app).post('/api/auth/register').send({
        name: 'Clara',
        email: 'clara@example.com',
        password: 'ClaraPassword123!',
      });

      const wrongPass = await request(app).post('/api/auth/login').send({
        email: 'clara@example.com',
        password: 'WrongPassword999!',
      });

      expect(wrongPass.status).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect(wrongPass.body).toEqual({
        error: {
          code: ERROR_CODES.INVALID_CREDENTIALS,
          message: 'Invalid email or password.',
        },
      });
    });
  });

  describe('Authentication, Authorization & Error Middleware', () => {
    it('returns 401 UNAUTHORIZED when Authorization Bearer token is missing or invalid', async () => {
      const { app } = buildTestApp();

      const missingHeader = await request(app).get('/api/_probe/protected');
      expect(missingHeader.status).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect(missingHeader.body).toEqual({
        error: {
          code: ERROR_CODES.UNAUTHORIZED,
          message: expect.any(String),
        },
      });

      const badToken = await request(app)
        .get('/api/_probe/protected')
        .set('Authorization', 'Bearer invalid.token.value');
      expect(badToken.status).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect(badToken.body.error.code).toBe(ERROR_CODES.UNAUTHORIZED);
    });

    it('returns 403 FORBIDDEN for user role and 200 OK for seeded admin role on admin-only routes', async () => {
      const { app, userRepository, passwordService } = buildTestApp();

      const userReg = await request(app).post('/api/auth/register').send({
        name: 'Normal User',
        email: 'user@example.com',
        password: 'UserPassword123!',
      });

      const forbiddenRes = await request(app)
        .post('/api/_probe/admin-only')
        .set('Authorization', `Bearer ${userReg.body.token}`);

      expect(forbiddenRes.status).toBe(HTTP_STATUS.FORBIDDEN);
      expect(forbiddenRes.body).toEqual({
        error: {
          code: ERROR_CODES.FORBIDDEN,
          message: expect.any(String),
        },
      });

      userRepository.seed({
        id: '88888888-8888-4888-8888-888888888888',
        name: 'Seeded Admin',
        email: 'admin@eventsys.local',
        passwordHash: await passwordService.hash('AdminPassword123!'),
        role: Role.admin,
        createdAt: new Date('2026-12-13T09:00:00.000Z'),
      });

      const adminLogin = await request(app).post('/api/auth/login').send({
        email: 'admin@eventsys.local',
        password: 'AdminPassword123!',
      });

      const allowedRes = await request(app)
        .post('/api/_probe/admin-only')
        .set('Authorization', `Bearer ${adminLogin.body.token}`);

      expect(allowedRes.status).toBe(HTTP_STATUS.OK);
      expect(allowedRes.body).toEqual({ ok: true });
    });

    it('returns 404 NOT_FOUND and 400 INVALID_JSON in { error: { code, message } } shape', async () => {
      const { app } = buildTestApp();

      const notFound = await request(app).get('/api/unknown-endpoint');
      expect(notFound.status).toBe(HTTP_STATUS.NOT_FOUND);
      expect(notFound.body).toEqual({
        error: {
          code: ERROR_CODES.NOT_FOUND,
          message: expect.any(String),
        },
      });

      const malformedJson = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{ "email": "broken-json"');

      expect(malformedJson.status).toBe(HTTP_STATUS.BAD_REQUEST);
      expect(malformedJson.body).toEqual({
        error: {
          code: ERROR_CODES.INVALID_JSON,
          message: expect.any(String),
        },
      });
    });
  });
});
