import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .default('mongodb://127.0.0.1:27017/flowforge'),
  POSTGRES_URL: z.string().optional().default(''),
  DATABASE_URL: z.string().optional().default(''),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters long'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),
  CLIENT_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  REDIS_URL: z.string().optional().default(''),
  HTTP_NODE_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
});

export function parseEnv(source = process.env) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}

export const env = parseEnv(process.env);

export function getPostgresConnectionString() {
  return process.env.POSTGRES_URL || process.env.DATABASE_URL || env.POSTGRES_URL || env.DATABASE_URL || '';
}

export function isPostgresMode() {
  return Boolean(getPostgresConnectionString() && !process.env.MONGODB_URI);
}
