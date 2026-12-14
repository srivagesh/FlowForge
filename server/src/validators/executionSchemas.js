import { z } from 'zod';

export const triggerExecutionSchema = z.object({
  payload: z.record(z.unknown()).optional().default({}),
  testRun: z.boolean().optional().default(true),
  sync: z.boolean().optional().default(false),
});
