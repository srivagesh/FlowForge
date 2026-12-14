import { getStore } from '../repositories/index.js';
import { ApiError } from '../utils/ApiError.js';
import { buildSampleWorkflows } from '../seed/sampleWorkflows.js';
import { assertValidWorkflowGraph } from '../validators/workflowSchemas.js';

function createDefaultTriggerNode() {
  return {
    id: 'trigger-1',
    type: 'trigger',
    position: { x: 250, y: 80 },
    data: {
      label: 'Manual / Webhook Trigger',
      triggerType: 'manual',
      samplePayload: { message: 'Hello from FlowForge' },
    },
  };
}

export async function listWorkflows(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const statusFilter = req.query.status;
    const store = getStore();

    const [{ workflows, totalCount, activeCount }, { recentExecutions, statusCounts }] =
      await Promise.all([
        store.workflows.listByOwner(req.user._id, { search, status: statusFilter }),
        store.executions.getSummaryByOwner(req.user._id),
      ]);

    const totalExecutions =
      statusCounts.queued + statusCounts.running + statusCounts.success + statusCounts.failed;
    const completedExecutions = statusCounts.success + statusCounts.failed;
    const successRate =
      completedExecutions > 0
        ? Math.round((statusCounts.success / completedExecutions) * 100)
        : 0;

    return res.status(200).json({
      success: true,
      data: {
        workflows,
        stats: {
          totalWorkflows: totalCount,
          activeWorkflows: activeCount,
          totalExecutions,
          successExecutions: statusCounts.success,
          failedExecutions: statusCounts.failed,
          successRate,
        },
        recentExecutions,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createWorkflow(req, res, next) {
  try {
    const { name, description, isActive, nodes, edges } = req.body;
    const initialNodes = nodes && nodes.length > 0 ? nodes : [createDefaultTriggerNode()];

    const workflow = await getStore().workflows.create(req.user._id, {
      name,
      description,
      isActive,
      nodes: initialNodes,
      edges: edges || [],
    });

    return res.status(201).json({
      success: true,
      data: { workflow },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getWorkflow(req, res, next) {
  try {
    const workflow = await getStore().workflows.findByIdForOwner(req.params.id, req.user._id);
    if (!workflow) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    return res.status(200).json({
      success: true,
      data: { workflow },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateWorkflow(req, res, next) {
  try {
    const store = getStore();
    const existing = await store.workflows.findByIdForOwner(req.params.id, req.user._id);
    if (!existing) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    const { name, description, isActive, nodes, edges } = req.body;

    if (nodes !== undefined || edges !== undefined) {
      const nextNodes = nodes !== undefined ? nodes : existing.nodes;
      const nextEdges = edges !== undefined ? edges : existing.edges;
      const check = assertValidWorkflowGraph(nextNodes, nextEdges);
      if (!check.success) {
        const details = check.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }));
        return next(new ApiError(400, 'Invalid workflow graph', details));
      }
    }

    const workflow = await store.workflows.updateForOwner(req.params.id, req.user._id, {
      name,
      description,
      isActive,
      nodes,
      edges,
    });

    return res.status(200).json({
      success: true,
      data: { workflow },
    });
  } catch (err) {
    return next(err);
  }
}

export async function toggleWorkflow(req, res, next) {
  try {
    const store = getStore();
    const existing = await store.workflows.findByIdForOwner(req.params.id, req.user._id);
    if (!existing) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    const workflow = await store.workflows.updateForOwner(req.params.id, req.user._id, {
      isActive: !existing.isActive,
    });

    return res.status(200).json({
      success: true,
      data: { workflow },
    });
  } catch (err) {
    return next(err);
  }
}

export async function duplicateWorkflow(req, res, next) {
  try {
    const store = getStore();
    const existing = await store.workflows.findByIdForOwner(req.params.id, req.user._id);
    if (!existing) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    const copy = await store.workflows.create(req.user._id, {
      name: `${existing.name} (Copy)`,
      description: existing.description,
      isActive: false,
      nodes: existing.nodes,
      edges: existing.edges,
    });

    return res.status(201).json({
      success: true,
      data: { workflow: copy },
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteWorkflow(req, res, next) {
  try {
    const deleted = await getStore().workflows.deleteForOwner(req.params.id, req.user._id);
    if (!deleted) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    return res.status(200).json({
      success: true,
      message: 'Workflow deleted successfully',
    });
  } catch (err) {
    return next(err);
  }
}

export async function seedSampleWorkflowsForUser(req, res, next) {
  try {
    const store = getStore();
    const samples = buildSampleWorkflows();
    const { workflows: existing } = await store.workflows.listByOwner(req.user._id);
    const existingNames = new Set(existing.map((w) => w.name));

    const toCreate = samples.filter((sample) => !existingNames.has(sample.name));
    const created = await store.workflows.insertManyForOwner(req.user._id, toCreate);

    return res.status(201).json({
      success: true,
      data: {
        insertedCount: created.length,
        workflows: created,
      },
    });
  } catch (err) {
    return next(err);
  }
}
