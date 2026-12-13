import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

export const NODE_ENV_VALUES = {
  DEVELOPMENT: 'development',
  TEST: 'test',
  PRODUCTION: 'production',
} as const;

export type NodeEnv = (typeof NODE_ENV_VALUES)[keyof typeof NODE_ENV_VALUES];

export const ENV_FILES = {
  DEFAULT: '.env',
  TEST: '.env.test',
} as const;

export const ENV_DEFAULTS = {
  NODE_ENV: NODE_ENV_VALUES.DEVELOPMENT,
  PORT: 4000,
  JWT_EXPIRES_IN: '1d',
  CORS_ORIGIN: 'http://localhost:5173',
} as const;

const POSTGRES_PROTOCOLS = new Set(['postgres:', 'postgresql:']);
const MIN_JWT_SECRET_LENGTH = 32;
const MIN_TCP_PORT = 1;
const MAX_TCP_PORT = 65535;

function isPostgresUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return POSTGRES_PROTOCOLS.has(parsed.protocol) && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

const postgresUrlSchema = z
  .string()
  .min(1, 'is required')
  .refine(isPostgresUrl, 'must be a valid PostgreSQL connection URL');

export const envSchema = z.object({
  NODE_ENV: z
    .enum([NODE_ENV_VALUES.DEVELOPMENT, NODE_ENV_VALUES.TEST, NODE_ENV_VALUES.PRODUCTION])
    .default(ENV_DEFAULTS.NODE_ENV),
  PORT: z.coerce
    .number()
    .int('must be an integer')
    .min(MIN_TCP_PORT, `must be >= ${MIN_TCP_PORT}`)
    .max(MAX_TCP_PORT, `must be <= ${MAX_TCP_PORT}`)
    .default(ENV_DEFAULTS.PORT),
  DATABASE_URL: postgresUrlSchema,
  DIRECT_URL: postgresUrlSchema,
  JWT_SECRET: z
    .string()
    .min(MIN_JWT_SECRET_LENGTH, `must be at least ${MIN_JWT_SECRET_LENGTH} characters`),
  JWT_EXPIRES_IN: z.string().min(1).default(ENV_DEFAULTS.JWT_EXPIRES_IN),
  CORS_ORIGIN: z.string().min(1).default(ENV_DEFAULTS.CORS_ORIGIN),
});

export type Env = z.infer<typeof envSchema>;

export interface LoadEnvOptions {
  cwd?: string;
  rawEnv?: Record<string, string | undefined>;
}

function formatEnvIssues(issues: z.core.$ZodIssue[]): string {
  return issues.map((issue) => `${issue.path.join('.') || 'ENV'}: ${issue.message}`).join('; ');
}

export function resolveEnvFilePath(nodeEnv?: string): string {
  // Isolate tests against a dedicated .env.test database so test runs never touch dev data.
  return nodeEnv === NODE_ENV_VALUES.TEST ? ENV_FILES.TEST : ENV_FILES.DEFAULT;
}

export function parseEnv(rawEnv: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    throw new Error(`Invalid environment configuration — ${formatEnvIssues(result.error.issues)}`);
  }

  return result.data;
}

export function loadEnv(options?: LoadEnvOptions): Env {
  const targetEnv = options?.rawEnv ?? process.env;
  const cwd = options?.cwd ?? process.cwd();
  const envFile = resolveEnvFilePath(targetEnv['NODE_ENV']);

  dotenv.config({
    path: path.resolve(cwd, envFile),
    override: false,
  });

  return parseEnv(targetEnv);
}
