import mongoose from 'mongoose';
import { env, getPostgresConnectionString, isPostgresMode } from '../src/config/env.js';
import { connectDB } from '../src/config/db.js';
import { checkPostgresHealth, ensurePostgresSchema } from '../src/repositories/postgresStore.js';
import { createApp } from '../src/app.js';

const app = createApp();
let mongoConnectionPromise = null;

async function ensureMongoConnection() {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (!mongoConnectionPromise) {
    mongoConnectionPromise = connectDB(env.MONGODB_URI).catch((err) => {
      mongoConnectionPromise = null;
      throw err;
    });
  }
  await mongoConnectionPromise;
}

export default async function handler(req, res) {
  const url = req.url || '';
  const usePostgres = isPostgresMode();

  if (url === '/api/health' || url.startsWith('/api/health?')) {
    if (usePostgres) {
      try {
        await checkPostgresHealth();
        return res.status(200).json({
          success: true,
          service: 'flowforge-api',
          environment: env.NODE_ENV,
          databaseDriver: 'supabase-postgres',
          databaseConfigured: true,
          databaseConnected: true,
          timestamp: new Date().toISOString(),
        });
      } catch (err) {
        return res.status(500).json({
          success: false,
          service: 'flowforge-api',
          databaseDriver: 'supabase-postgres',
          databaseConfigured: true,
          databaseConnected: false,
          message: err.message,
        });
      }
    }

    return res.status(200).json({
      success: true,
      service: 'flowforge-api',
      environment: env.NODE_ENV,
      databaseDriver: 'mongodb',
      databaseConfigured: Boolean(process.env.MONGODB_URI),
      databaseConnected: mongoose.connection.readyState === 1,
      timestamp: new Date().toISOString(),
    });
  }

  if (usePostgres) {
    if (!getPostgresConnectionString()) {
      return res.status(503).json({
        success: false,
        message: 'Supabase Postgres is not configured on Vercel.',
      });
    }
    await ensurePostgresSchema();
    return app(req, res);
  }

  if (process.env.VERCEL && !process.env.MONGODB_URI) {
    return res.status(503).json({
      success: false,
      message: 'Database not configured: set POSTGRES_URL or MONGODB_URI in Vercel Environment Variables.',
    });
  }

  await ensureMongoConnection();
  return app(req, res);
}
