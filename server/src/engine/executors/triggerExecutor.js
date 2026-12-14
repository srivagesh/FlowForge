export async function executeTriggerNode(node, _input, executionContext) {
  const incomingTrigger = executionContext.trigger;
  const payload =
    incomingTrigger && Object.keys(incomingTrigger).length > 0
      ? incomingTrigger
      : node.data?.samplePayload || {};

  return {
    triggeredAt: new Date().toISOString(),
    triggerType: executionContext.triggerType || 'manual',
    payload,
  };
}
