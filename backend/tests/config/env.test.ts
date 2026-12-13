import { describe, expect, it } from 'vitest';
import {
  ENV_DEFAULTS,
  ENV_FILES,
  NODE_ENV_VALUES,
  parseEnv,
  resolveEnvFilePath,
} from '../../src/config/env.js';

const VALID_ENV = {
  NODE_ENV: 'development',
  PORT: '4000',
  DATABASE_URL:
    'postgresql://postgres.projref:secret@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true',
  DIRECT_URL: 'postgresql://postgres:secret@db.projref.supabase.co:5432/postgres',
  JWT_SECRET: 'a-very-secure-jwt-secret-key-at-least-32-chars',
  JWT_EXPIRES_IN: '1d',
  CORS_ORIGIN: 'http://localhost:5173',
} as const;

describe('parseEnv', () => {
  it('parses a complete, valid Supabase and JWT configuration', () => {
    const config = parseEnv(VALID_ENV);

    expect(config).toEqual({
      NODE_ENV: NODE_ENV_VALUES.DEVELOPMENT,
      PORT: 4000,
      DATABASE_URL: VALID_ENV.DATABASE_URL,
      DIRECT_URL: VALID_ENV.DIRECT_URL,
      JWT_SECRET: VALID_ENV.JWT_SECRET,
      JWT_EXPIRES_IN: '1d',
      CORS_ORIGIN: 'http://localhost:5173',
    });
  });

  it('applies sensible defaults when optional environment variables are omitted', () => {
    const config = parseEnv({
      DATABASE_URL: VALID_ENV.DATABASE_URL,
      DIRECT_URL: VALID_ENV.DIRECT_URL,
      JWT_SECRET: VALID_ENV.JWT_SECRET,
    });

    expect(config.NODE_ENV).toBe(ENV_DEFAULTS.NODE_ENV);
    expect(config.PORT).toBe(ENV_DEFAULTS.PORT);
    expect(config.JWT_EXPIRES_IN).toBe(ENV_DEFAULTS.JWT_EXPIRES_IN);
    expect(config.CORS_ORIGIN).toBe(ENV_DEFAULTS.CORS_ORIGIN);
  });

  it('rejects when pooled DATABASE_URL is missing', () => {
    const { DATABASE_URL: _omitted, ...envWithoutDbUrl } = VALID_ENV;

    expect(() => parseEnv(envWithoutDbUrl)).toThrow(/DATABASE_URL/);
  });

  it('rejects when migration DIRECT_URL is missing', () => {
    const { DIRECT_URL: _omitted, ...envWithoutDirectUrl } = VALID_ENV;

    expect(() => parseEnv(envWithoutDirectUrl)).toThrow(/DIRECT_URL/);
  });

  it('rejects non-PostgreSQL connection strings for DATABASE_URL and DIRECT_URL', () => {
    expect(() =>
      parseEnv({
        ...VALID_ENV,
        DATABASE_URL: 'mysql://user:pass@localhost:3306/events',
      }),
    ).toThrow(/DATABASE_URL/);

    expect(() =>
      parseEnv({
        ...VALID_ENV,
        DIRECT_URL: 'https://example.com/not-postgres',
      }),
    ).toThrow(/DIRECT_URL/);
  });

  it('rejects missing or too-short JWT_SECRET values', () => {
    const { JWT_SECRET: _omitted, ...envWithoutSecret } = VALID_ENV;

    expect(() => parseEnv(envWithoutSecret)).toThrow(/JWT_SECRET/);
    expect(() => parseEnv({ ...VALID_ENV, JWT_SECRET: 'too-short' })).toThrow(/JWT_SECRET/);
  });

  it('rejects invalid PORT values outside TCP port range', () => {
    expect(() => parseEnv({ ...VALID_ENV, PORT: 'not-a-number' })).toThrow(/PORT/);
    expect(() => parseEnv({ ...VALID_ENV, PORT: '0' })).toThrow(/PORT/);
    expect(() => parseEnv({ ...VALID_ENV, PORT: '70000' })).toThrow(/PORT/);
  });

  it('rejects unsupported NODE_ENV values', () => {
    expect(() => parseEnv({ ...VALID_ENV, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});

describe('resolveEnvFilePath', () => {
  it('selects .env.test when running in the test environment to isolate the test database', () => {
    expect(resolveEnvFilePath(NODE_ENV_VALUES.TEST)).toBe(ENV_FILES.TEST);
  });

  it('selects .env for development, production, or unset NODE_ENV', () => {
    expect(resolveEnvFilePath(NODE_ENV_VALUES.DEVELOPMENT)).toBe(ENV_FILES.DEFAULT);
    expect(resolveEnvFilePath(NODE_ENV_VALUES.PRODUCTION)).toBe(ENV_FILES.DEFAULT);
    expect(resolveEnvFilePath(undefined)).toBe(ENV_FILES.DEFAULT);
  });
});
