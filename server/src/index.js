import http from 'node:http';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { initSocketServer } from './config/socket.js';
import { closeQueueSystem, initQueueSystem } from './queue/dispatcher.js';
import { createApp } from './app.js';

async function bootstrap() {
  await connectDB(env.MONGODB_URI);
  console.log('[FlowForge] Connected to MongoDB');

  const queueInfo = await initQueueSystem();
  console.log(`[FlowForge] Execution queue driver: ${queueInfo.driver}`);

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(env.PORT, () => {
    console.log(`[FlowForge] Server listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`[FlowForge] Received ${signal}, shutting down...`);
    server.close(async () => {
      await closeQueueSystem();
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[FlowForge] Failed to start server:', err);
  process.exit(1);
});
