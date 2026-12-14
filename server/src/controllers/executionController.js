import { Workflow } from '../models/Workflow.js';
import { Execution } from '../models/Execution.js';
import { ApiError } from '../utils/ApiError.js';
import { dispatchExecution, getQueueDriver } from '../queue/dispatcher.js';

export async function executeWorkflowManually(req, res, next) {
  try {
    const workflow = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
    if (!workflow) {
      return next(new ApiError(404, 'Workflow not found'));
    }

    const { payload, testRun, sync } = req.body || {};

    if (!workflow.isActive && !testRun) {
      return next(new ApiError(409, 'Workflow is currently inactive'));
    }

    const hasTrigger = workflow.nodes.some((n) => n.type === 'trigger');
    if (!hasTrigger) {
      return next(new ApiError(400, 'Workflow must include a trigger node before execution'));
    }

    const execution = await Execution.create({
      workflow: workflow._id,
      owner: req.user._id,
      workflowName: workflow.name,
      status: 'queued',
      triggerType: 'manual',
      triggerPayload: payload || {},
      queueDriver: getQueueDriver(),
    });

    await dispatchExecution(execution._id, { runSync: Boolean(sync) });

    const latestExecution = sync ? await Execution.findById(execution._id) : execution;

    return res.status(sync ? 200 : 202).json({
      success: true,
      data: {
        execution: latestExecution,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function listExecutions(req, res, next) {
  try {
    const { workflowId, status } = req.query;
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const filter = { owner: req.user._id };
    if (workflowId) filter.workflow = workflowId;
    if (status && ['queued', 'running', 'success', 'failed'].includes(status)) {
      filter.status = status;
    }

    const [executions, total] = await Promise.all([
      Execution.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('-triggerPayload'),
      Execution.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        executions,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getExecution(req, res, next) {
  try {
    const execution = await Execution.findOne({ _id: req.params.id, owner: req.user._id });
    if (!execution) {
      return next(new ApiError(404, 'Execution not found'));
    }

    return res.status(200).json({
      success: true,
      data: { execution },
    });
  } catch (err) {
    return next(err);
  }
}
