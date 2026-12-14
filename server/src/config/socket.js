import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from './env.js';
import { Execution } from '../models/Execution.js';

let ioInstance = null;

export function initSocketServer(httpServer) {
  const allowedOrigins = env.CLIENT_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  ioInstance = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    try {
      const rawToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');

      if (!rawToken) {
        return next(new Error('Authentication required'));
      }

      const payload = jwt.verify(rawToken, env.JWT_SECRET);
      socket.userId = String(payload.sub);
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.join(`user:${socket.userId}`);

    socket.on('execution:subscribe', async (executionId) => {
      if (!executionId) return;
      try {
        const exec = await Execution.findOne({ _id: executionId, owner: socket.userId }).select('_id');
        if (exec) {
          socket.join(`execution:${executionId}`);
        }
      } catch {
        // Ignore malformed subscription IDs
      }
    });

    socket.on('execution:unsubscribe', (executionId) => {
      if (executionId) {
        socket.leave(`execution:${executionId}`);
      }
    });
  });

  return ioInstance;
}

export function emitExecutionEvent(ownerId, executionId, eventName, payload) {
  if (!ioInstance) return;
  const enriched = {
    executionId: String(executionId),
    ...payload,
    timestamp: new Date().toISOString(),
  };
  ioInstance.to(`user:${String(ownerId)}`).emit(eventName, enriched);
  ioInstance.to(`execution:${String(executionId)}`).emit(eventName, enriched);
}

export function getIO() {
  return ioInstance;
}
