const MAX_DELAY_MS = 60000;

export async function executeDelayNode(node) {
  const requestedMs = Number(node.data?.durationMs ?? 500);
  if (Number.isNaN(requestedMs) || requestedMs < 0) {
    throw new Error('Delay duration must be a non-negative number');
  }

  const boundedMs = Math.min(requestedMs, MAX_DELAY_MS);
  await new Promise((resolve) => setTimeout(resolve, boundedMs));

  return {
    delayedMs: boundedMs,
    resumedAt: new Date().toISOString(),
  };
}
