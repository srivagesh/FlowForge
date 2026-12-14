import { Workflow } from '../models/Workflow.js';
import { Execution } from '../models/Execution.js';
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

    const filter = { owner: req.user._id };
    if (search) {
      filter.name = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }
    if (statusFilter === 'active') {
      filter.isActive = true;
    } else if (statusFilter === 'inactive') {
      filter.isActive = false;
    }

    const [workflows, allOwnedWorkflows, recentExecutions, executionStatsAgg] = await Promise.all([
      Workflow.find(filter).sort({ updatedAt: -1 }),
      Workflow.find({ owner: req.user._id }).select('isActive'),
      Execution.find({ owner: req.user._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('workflow workflowName status triggerType durationMs createdAt'),
      Execution.aggregate([
        { $match: { owner: req.user._id } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const statusCounts = executionStatsAgg.reduce(
      (acc, item) => {
        acc[item._id] = item.count;
        return acc;
      },
      { queued: 0, running: 0, success: 0, failed: 0 }
    );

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
          totalWorkflows: allOwnedWorkflows.length,
          activeWorkflows: allOwnedWorkflows.filter((w) => w.isActive).length,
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

    const workflow = await Workflow.create({
      owner: req.user._id,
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
    const workflow = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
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
    const workflow = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
    if (!workflow) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    const { name, description, isActive, nodes, edges } = req.body;

    if (nodes !== undefined || edges !== undefined) {
      const nextNodes = nodes !== undefined ? nodes : workflow.nodes.map((n) => n.toObject());
      const nextEdges = edges !== undefined ? edges : workflow.edges.map((e) => e.toObject());
      const check = assertValidWorkflowGraph(nextNodes, nextEdges);
      if (!check.success) {
        const details = check.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }));
        return next(new ApiError(400, 'Invalid workflow graph', details));
      }
    }

    if (name !== undefined) workflow.name = name;
    if (description !== undefined) workflow.description = description;
    if (isActive !== undefined) workflow.isActive = isActive;
    if (nodes !== undefined) workflow.nodes = nodes;
    if (edges !== undefined) workflow.edges = edges;

    await workflow.save();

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
    const workflow = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
    if (!workflow) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    workflow.isActive = !workflow.isActive;
    await workflow.save();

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
    const existing = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
    if (!existing) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    const copy = await Workflow.create({
      owner: req.user._id,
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
    const workflow = await Workflow.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!workflow) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    await Execution.deleteMany({ workflow: workflow._id, owner: req.user._id });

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
    const samples = buildSampleWorkflows();
    const existingNames = new Set(
      (await Workflow.find({ owner: req.user._id }).select('name')).map((w) => w.name)
    );

    const toCreate = samples
      .filter((sample) => !existingNames.has(sample.name))
      .map((sample) => ({ ...sample, owner: req.user._id }));

    const created = toCreate.length > 0 ? await Workflow.insertMany(toCreate) : [];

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
