import { Workflow } from '../models/Workflow.js';
import { Execution } from '../models/Execution.js';
import { ApiError } from '../utils/ApiError.js';
import { dispatchExecution, getQueueDriver } from '../queue/dispatcher.js';

export async function triggerWebhook(req, res, next) {
  try {
    const { workflowId, token } = req.params;

    const workflow = await Workflow.findById(workflowId);
    if (!workflow || workflow.webhookToken !== token) {
      return next(new ApiError(404, 'Webhook endpoint not found'));
    }

    if (!workflow.isActive) {
      return next(new ApiError(409, 'Workflow is inactive and cannot accept webhook triggers'));
    }

    const triggerPayload = {
      body: req.body && typeof req.body === 'object' ? req.body : {},
      query: req.query || {},
      method: req.method,
      receivedAt: new Date().toISOString(),
    };

    const execution = await Execution.create({
      workflow: workflow._id,
      owner: workflow.owner,
      workflowName: workflow.name,
      status: 'queued',
      triggerType: 'webhook',
      triggerPayload,
      queueDriver: getQueueDriver(),
    });

    await dispatchExecution(execution._id);

    return res.status(202).json({
      success: true,
      data: {
        executionId: execution._id,
        status: execution.status,
      },
    });
  } catch (err) {
    return next(err);
  }
}
