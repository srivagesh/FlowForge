import { resolveTemplateValue } from '../templateResolver.js';

export async function executeActionNode(node, input, executionContext) {
  const actionType = node.data?.actionType || 'log';
  const message = resolveTemplateValue(node.data?.message || '', executionContext);
  const payload = resolveTemplateValue(node.data?.payload || {}, executionContext);

  if (node.data?.simulateError) {
    throw new Error(message || 'Simulated action failure');
  }

  return {
    actionType,
    message,
    payload,
    receivedFromUpstream: input ?? null,
    executedAt: new Date().toISOString(),
  };
}
