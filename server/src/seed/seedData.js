import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Workflow } from '../models/Workflow.js';
import { Execution } from '../models/Execution.js';
import { buildSampleWorkflows } from './sampleWorkflows.js';

export async function runSeed({ closeConnection = true } = {}) {
  await connectDB(env.MONGODB_URI);

  let demoUser = await User.findOne({ email: 'demo@flowforge.dev' });
  if (!demoUser) {
    demoUser = await User.create({
      name: 'Megaraj Srivagesh (Demo)',
      email: 'demo@flowforge.dev',
      password: 'DemoPassword123!',
    });
    console.log('[Seed] Created demo user: demo@flowforge.dev / DemoPassword123!');
  }

  const samples = buildSampleWorkflows();
  const existingNames = new Set(
    (await Workflow.find({ owner: demoUser._id }).select('name')).map((w) => w.name)
  );

  let insertedWorkflows = 0;
  for (const sample of samples) {
    if (!existingNames.has(sample.name)) {
      const wf = await Workflow.create({
        ...sample,
        owner: demoUser._id,
        stats: {
          totalRuns: 2,
          successRuns: 2,
          failedRuns: 0,
          lastRunAt: new Date(),
        },
      });
      insertedWorkflows += 1;

      await Execution.create({
        workflow: wf._id,
        owner: demoUser._id,
        workflowName: wf.name,
        status: 'success',
        triggerType: 'manual',
        triggerPayload: wf.nodes[0]?.data?.samplePayload || {},
        queueDriver: 'in-process',
        steps: [
          {
            nodeId: 'trigger-1',
            nodeType: 'trigger',
            label: wf.nodes[0]?.data?.label || 'Trigger',
            status: 'success',
            startedAt: new Date(Date.now() - 180),
            finishedAt: new Date(Date.now() - 170),
            durationMs: 10,
            input: {},
            output: wf.nodes[0]?.data?.samplePayload || {},
          },
        ],
        logs: [
          { level: 'info', nodeId: 'trigger-1', message: 'Sample seeded execution completed' },
        ],
        startedAt: new Date(Date.now() - 180),
        finishedAt: new Date(),
        durationMs: 180,
      });
    }
  }

  console.log(`[Seed] Inserted ${insertedWorkflows} sample workflows for demo@flowforge.dev`);

  if (closeConnection) {
    await disconnectDB();
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isDirectExecution) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    });
}
