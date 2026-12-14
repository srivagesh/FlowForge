import { Execution } from '../models/Execution.js';
import { Workflow } from '../models/Workflow.js';
import { emitExecutionEvent } from '../config/socket.js';
import { executeTriggerNode } from './executors/triggerExecutor.js';
import { executeConditionNode } from './executors/conditionExecutor.js';
import { executeHttpNode } from './executors/httpExecutor.js';
import { executeDelayNode } from './executors/delayExecutor.js';
import { executeActionNode } from './executors/actionExecutor.js';

const EXECUTORS = {
  trigger: executeTriggerNode,
  condition: executeConditionNode,
  httpRequest: executeHttpNode,
  delay: executeDelayNode,
  action: executeActionNode,
};

function selectOutgoingEdges(node, nodeOutput, allOutgoingEdges) {
  if (node.type !== 'condition') {
    return allOutgoingEdges;
  }

  const branch = nodeOutput?.branch;
  const matchingHandleEdges = allOutgoingEdges.filter(
    (edge) => edge.sourceHandle && edge.sourceHandle === branch
  );
  if (matchingHandleEdges.length > 0) {
    return matchingHandleEdges;
  }

  // Only fall back to unlabeled edges when no explicit true/false handles exist on this node
  const hasExplicitHandles = allOutgoingEdges.some(
    (edge) => edge.sourceHandle === 'true' || edge.sourceHandle === 'false'
  );
  if (hasExplicitHandles) {
    return [];
  }
  return allOutgoingEdges;
}

export class WorkflowEngine {
  static async runExecution(executionId) {
    const execution = await Execution.findById(executionId);
    if (!execution) {
      throw new Error(`Execution ${executionId} not found`);
    }

    const workflow = await Workflow.findById(execution.workflow);
    if (!workflow) {
      execution.status = 'failed';
      execution.error = 'Associated workflow no longer exists';
      execution.finishedAt = new Date();
      await execution.save();
      return execution;
    }

    const runStartedAt = new Date();
    execution.status = 'running';
    execution.startedAt = runStartedAt;
    execution.steps = [];
    execution.logs.push({
      level: 'info',
      message: `Execution started for workflow "${workflow.name}" (${execution.triggerType})`,
    });
    await execution.save();

    emitExecutionEvent(execution.owner, execution._id, 'execution:started', {
      workflowId: String(workflow._id),
      workflowName: workflow.name,
      status: 'running',
    });

    const nodes = workflow.nodes.map((n) => (n.toObject ? n.toObject() : n));
    const edges = workflow.edges.map((e) => (e.toObject ? e.toObject() : e));

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const outgoingMap = new Map(nodes.map((n) => [n.id, []]));
    for (const edge of edges) {
      if (outgoingMap.has(edge.source)) {
        outgoingMap.get(edge.source).push(edge);
      }
    }

    const triggerNode = nodes.find((n) => n.type === 'trigger');
    if (!triggerNode) {
      const errMsg = 'Workflow has no trigger node';
      execution.status = 'failed';
      execution.error = errMsg;
      execution.finishedAt = new Date();
      execution.durationMs = execution.finishedAt - runStartedAt;
      execution.logs.push({ level: 'error', message: errMsg });
      await execution.save();
      await Workflow.findByIdAndUpdate(workflow._id, {
        $inc: { 'stats.totalRuns': 1, 'stats.failedRuns': 1 },
        $set: { 'stats.lastRunAt': execution.finishedAt },
      });
      emitExecutionEvent(execution.owner, execution._id, 'execution:finished', {
        status: 'failed',
        error: errMsg,
      });
      return execution;
    }

    const executionContext = {
      trigger: execution.triggerPayload || {},
      triggerType: execution.triggerType,
      steps: {},
    };

    const queue = [{ nodeId: triggerNode.id, input: executionContext.trigger }];
    const visited = new Set([triggerNode.id]);
    let failedError = null;

    while (queue.length > 0 && !failedError) {
      const { nodeId, input } = queue.shift();
      const node = nodeMap.get(nodeId);
      if (!node) continue;

      const label = node.data?.label || node.type;
      const stepStartedAt = new Date();

      const stepRecord = {
        nodeId: node.id,
        nodeType: node.type,
        label,
        status: 'running',
        startedAt: stepStartedAt,
        finishedAt: null,
        durationMs: 0,
        input,
        output: null,
        error: null,
      };
      execution.steps.push(stepRecord);
      execution.logs.push({
        level: 'info',
        nodeId: node.id,
        message: `Running ${node.type} node "${label}"`,
      });
      await execution.save();

      emitExecutionEvent(execution.owner, execution._id, 'node:started', {
        nodeId: node.id,
        nodeType: node.type,
        label,
      });

      const executor = EXECUTORS[node.type];
      if (!executor) {
        failedError = `Unknown node type: ${node.type}`;
        const step = execution.steps[execution.steps.length - 1];
        step.status = 'failed';
        step.error = failedError;
        step.finishedAt = new Date();
        step.durationMs = step.finishedAt - stepStartedAt;
        execution.logs.push({ level: 'error', nodeId: node.id, message: failedError });
        await execution.save();
        emitExecutionEvent(execution.owner, execution._id, 'node:failed', {
          nodeId: node.id,
          error: failedError,
        });
        break;
      }

      try {
        const output = await executor(node, input, executionContext);

        if (node.type === 'trigger' && output?.payload) {
          executionContext.trigger = output.payload;
        }
        executionContext.steps[node.id] = output;

        const stepFinishedAt = new Date();
        const step = execution.steps[execution.steps.length - 1];
        step.status = 'success';
        step.output = output;
        step.finishedAt = stepFinishedAt;
        step.durationMs = stepFinishedAt - stepStartedAt;

        execution.logs.push({
          level: 'info',
          nodeId: node.id,
          message: `Completed "${label}" in ${step.durationMs}ms`,
        });
        await execution.save();

        emitExecutionEvent(execution.owner, execution._id, 'node:completed', {
          nodeId: node.id,
          nodeType: node.type,
          label,
          durationMs: step.durationMs,
          output,
        });

        const nextEdges = selectOutgoingEdges(node, output, outgoingMap.get(node.id) || []);
        for (const edge of nextEdges) {
          if (!visited.has(edge.target)) {
            visited.add(edge.target);
            queue.push({ nodeId: edge.target, input: output });
          }
        }
      } catch (err) {
        failedError = err.message || 'Node execution failed';
        const stepFinishedAt = new Date();
        const step = execution.steps[execution.steps.length - 1];
        step.status = 'failed';
        step.error = failedError;
        step.finishedAt = stepFinishedAt;
        step.durationMs = stepFinishedAt - stepStartedAt;

        execution.logs.push({
          level: 'error',
          nodeId: node.id,
          message: `Node "${label}" failed: ${failedError}`,
        });
        await execution.save();

        emitExecutionEvent(execution.owner, execution._id, 'node:failed', {
          nodeId: node.id,
          nodeType: node.type,
          label,
          error: failedError,
        });
      }
    }

    // Mark unvisited nodes (inactive branches or downstream of failure) as skipped
    const executedNodeIds = new Set(execution.steps.map((s) => s.nodeId));
    for (const node of nodes) {
      if (!executedNodeIds.has(node.id)) {
        execution.steps.push({
          nodeId: node.id,
          nodeType: node.type,
          label: node.data?.label || node.type,
          status: 'skipped',
          durationMs: 0,
        });
      }
    }

    const finishedAt = new Date();
    execution.finishedAt = finishedAt;
    execution.durationMs = finishedAt - runStartedAt;
    execution.status = failedError ? 'failed' : 'success';
    execution.error = failedError;
    execution.logs.push({
      level: failedError ? 'error' : 'info',
      message: failedError
        ? `Workflow execution failed after ${execution.durationMs}ms: ${failedError}`
        : `Workflow execution completed successfully in ${execution.durationMs}ms`,
    });
    await execution.save();

    await Workflow.findByIdAndUpdate(workflow._id, {
      $inc: {
        'stats.totalRuns': 1,
        ...(failedError ? { 'stats.failedRuns': 1 } : { 'stats.successRuns': 1 }),
      },
      $set: { 'stats.lastRunAt': finishedAt },
    });

    emitExecutionEvent(execution.owner, execution._id, 'execution:finished', {
      workflowId: String(workflow._id),
      status: execution.status,
      durationMs: execution.durationMs,
      error: execution.error,
    });

    return execution;
  }
}
