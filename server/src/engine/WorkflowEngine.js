import { getStore } from '../repositories/index.js';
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
    const store = getStore();
    const execution = await store.executions.findById(executionId);
    if (!execution) {
      throw new Error(`Execution ${executionId} not found`);
    }

    const workflow = await store.workflows.findById(execution.workflow);
    if (!workflow) {
      const finishedAt = new Date();
      return store.executions.updateById(execution._id, {
        status: 'failed',
        error: 'Associated workflow no longer exists',
        finishedAt,
      });
    }

    const runStartedAt = new Date();
    const logs = [
      ...(execution.logs || []),
      {
        timestamp: new Date(),
        level: 'info',
        message: `Execution started for workflow "${workflow.name}" (${execution.triggerType})`,
      },
    ];
    let steps = [];

    await store.executions.updateById(execution._id, {
      status: 'running',
      startedAt: runStartedAt,
      steps,
      logs,
    });

    emitExecutionEvent(execution.owner, execution._id, 'execution:started', {
      workflowId: String(workflow._id),
      workflowName: workflow.name,
      status: 'running',
    });

    const nodes = workflow.nodes || [];
    const edges = workflow.edges || [];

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
      const finishedAt = new Date();
      const durationMs = finishedAt - runStartedAt;
      logs.push({ timestamp: new Date(), level: 'error', message: errMsg });

      const failedExec = await store.executions.updateById(execution._id, {
        status: 'failed',
        error: errMsg,
        finishedAt,
        durationMs,
        logs,
      });
      await store.workflows.incrementStats(workflow._id, { success: false, finishedAt });
      emitExecutionEvent(execution.owner, execution._id, 'execution:finished', {
        status: 'failed',
        error: errMsg,
      });
      return failedExec;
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
      steps = [...steps, stepRecord];
      logs.push({
        timestamp: new Date(),
        level: 'info',
        nodeId: node.id,
        message: `Running ${node.type} node "${label}"`,
      });
      await store.executions.updateById(execution._id, { steps, logs });

      emitExecutionEvent(execution.owner, execution._id, 'node:started', {
        nodeId: node.id,
        nodeType: node.type,
        label,
      });

      const executor = EXECUTORS[node.type];
      if (!executor) {
        failedError = `Unknown node type: ${node.type}`;
        const step = steps[steps.length - 1];
        step.status = 'failed';
        step.error = failedError;
        step.finishedAt = new Date();
        step.durationMs = step.finishedAt - stepStartedAt;
        logs.push({ timestamp: new Date(), level: 'error', nodeId: node.id, message: failedError });
        await store.executions.updateById(execution._id, { steps, logs });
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
        const step = steps[steps.length - 1];
        step.status = 'success';
        step.output = output;
        step.finishedAt = stepFinishedAt;
        step.durationMs = stepFinishedAt - stepStartedAt;

        logs.push({
          timestamp: new Date(),
          level: 'info',
          nodeId: node.id,
          message: `Completed "${label}" in ${step.durationMs}ms`,
        });
        await store.executions.updateById(execution._id, { steps, logs });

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
        const step = steps[steps.length - 1];
        step.status = 'failed';
        step.error = failedError;
        step.finishedAt = stepFinishedAt;
        step.durationMs = stepFinishedAt - stepStartedAt;

        logs.push({
          timestamp: new Date(),
          level: 'error',
          nodeId: node.id,
          message: `Node "${label}" failed: ${failedError}`,
        });
        await store.executions.updateById(execution._id, { steps, logs });

        emitExecutionEvent(execution.owner, execution._id, 'node:failed', {
          nodeId: node.id,
          nodeType: node.type,
          label,
          error: failedError,
        });
      }
    }

    const executedNodeIds = new Set(steps.map((s) => s.nodeId));
    for (const node of nodes) {
      if (!executedNodeIds.has(node.id)) {
        steps.push({
          nodeId: node.id,
          nodeType: node.type,
          label: node.data?.label || node.type,
          status: 'skipped',
          durationMs: 0,
        });
      }
    }

    const finishedAt = new Date();
    const durationMs = finishedAt - runStartedAt;
    const status = failedError ? 'failed' : 'success';
    logs.push({
      timestamp: new Date(),
      level: failedError ? 'error' : 'info',
      message: failedError
        ? `Workflow execution failed after ${durationMs}ms: ${failedError}`
        : `Workflow execution completed successfully in ${durationMs}ms`,
    });

    const finalExecution = await store.executions.updateById(execution._id, {
      steps,
      logs,
      finishedAt,
      durationMs,
      status,
      error: failedError,
    });

    await store.workflows.incrementStats(workflow._id, {
      success: !failedError,
      finishedAt,
    });

    emitExecutionEvent(execution.owner, execution._id, 'execution:finished', {
      workflowId: String(workflow._id),
      status,
      durationMs,
      error: failedError,
    });

    return finalExecution;
  }
}
