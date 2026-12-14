import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';

const app = createApp();
let connectionPromise = null;

async function ensureDatabaseConnection() {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (!connectionPromise) {
    connectionPromise = connectDB(env.MONGODB_URI).catch((err) => {
      connectionPromise = null;
      throw err;
    });
  }
  await connectionPromise;
}

export default async function handler(req, res) {
  const url = req.url || '';

  if (url === '/api/health' || url.startsWith('/api/health?')) {
    return res.status(200).json({
      success: true,
      service: 'flowforge-api',
      environment: env.NODE_ENV,
      databaseConfigured: Boolean(process.env.MONGODB_URI),
      databaseConnected: mongoose.connection.readyState === 1,
      timestamp: new Date().toISOString(),
    });
  }

  if (process.env.VERCEL && !process.env.MONGODB_URI) {
    return res.status(503).json({
      success: false,
      message: 'Database not configured: set MONGODB_URI in Vercel Environment Variables.',
    });
  }

  await ensureDatabaseConnection();
  return app(req, res);
}
