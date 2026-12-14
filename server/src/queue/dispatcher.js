import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../config/env.js';
import { WorkflowEngine } from '../engine/WorkflowEngine.js';

const QUEUE_NAME = 'flowforge-executions';

let redisConnection = null;
let executionQueue = null;
let executionWorker = null;
let activeDriver = 'in-process';

export function getQueueDriver() {
  return activeDriver;
}

export async function initQueueSystem() {
  if (!env.REDIS_URL) {
    activeDriver = 'in-process';
    return { driver: activeDriver };
  }

  try {
    redisConnection = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
    });

    await redisConnection.connect();

    executionQueue = new Queue(QUEUE_NAME, {
      connection: redisConnection,
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });

    executionWorker = new Worker(
      QUEUE_NAME,
      async (job) => {
        await WorkflowEngine.runExecution(job.data.executionId);
      },
      {
        connection: redisConnection,
        concurrency: 5,
      }
    );

    executionWorker.on('failed', (job, err) => {
      console.error(`[BullMQ] Job ${job?.id} failed:`, err.message);
    });

    activeDriver = 'bullmq';
    return { driver: activeDriver };
  } catch (err) {
    console.warn(
      `[FlowForge Queue] Redis unavailable (${err.message}); falling back to in-process async execution.`
    );
    await closeQueueSystem();
    activeDriver = 'in-process';
    return { driver: activeDriver };
  }
}

export async function dispatchExecution(executionId, { runSync = false } = {}) {
  if (runSync || process.env.VERCEL) {
    await WorkflowEngine.runExecution(executionId);
    return { driver: 'in-process', mode: 'sync' };
  }

  if (activeDriver === 'bullmq' && executionQueue) {
    await executionQueue.add('execute-workflow', { executionId: String(executionId) });
    return { driver: 'bullmq', mode: 'async' };
  }

  setImmediate(() => {
    WorkflowEngine.runExecution(executionId).catch((err) => {
      console.error(`[FlowForge Engine] Unhandled async execution error (${executionId}):`, err);
    });
  });

  return { driver: 'in-process', mode: 'async' };
}

export async function closeQueueSystem() {
  if (executionWorker) {
    await executionWorker.close();
    executionWorker = null;
  }
  if (executionQueue) {
    await executionQueue.close();
    executionQueue = null;
  }
  if (redisConnection) {
    await redisConnection.quit().catch(() => {});
    redisConnection = null;
  }
  activeDriver = 'in-process';
}
