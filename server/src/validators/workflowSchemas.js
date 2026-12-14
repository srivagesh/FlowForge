import { z } from 'zod';
import { NODE_TYPES } from '../models/Workflow.js';

const positionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

const workflowNodeSchema = z.object({
  id: z.string().trim().min(1, 'Node id is required').max(100),
  type: z.enum(NODE_TYPES),
  position: positionSchema,
  data: z.record(z.unknown()).optional().default({}),
});

const workflowEdgeSchema = z.object({
  id: z.string().trim().min(1, 'Edge id is required').max(150),
  source: z.string().trim().min(1, 'Edge source is required'),
  target: z.string().trim().min(1, 'Edge target is required'),
  sourceHandle: z.string().nullable().optional().default(null),
  targetHandle: z.string().nullable().optional().default(null),
  label: z.string().max(100).optional().default(''),
  type: z.string().max(50).optional().default('smoothstep'),
});

/**
 * Validates that the workflow graph is structurally sound and acyclic (DAG).
 */
function validateGraphStructure(nodes, edges, ctx) {
  const nodeIds = new Set();
  let triggerCount = 0;

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (nodeIds.has(node.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nodes', i, 'id'],
        message: `Duplicate node id "${node.id}"`,
      });
    }
    nodeIds.add(node.id);
    if (node.type === 'trigger') {
      triggerCount += 1;
    }
  }

  if (nodes.length > 0 && triggerCount > 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['nodes'],
      message: 'A workflow can have at most one trigger node',
    });
  }

  const adjacency = new Map();
  for (const id of nodeIds) {
    adjacency.set(id, []);
  }

  for (let i = 0; i < edges.length; i += 1) {
    const edge = edges[i];
    if (edge.source === edge.target) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['edges', i],
        message: `Self-loop detected on node "${edge.source}"`,
      });
      continue;
    }
    if (!nodeIds.has(edge.source)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['edges', i, 'source'],
        message: `Edge source "${edge.source}" does not match any node`,
      });
    }
    if (!nodeIds.has(edge.target)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['edges', i, 'target'],
        message: `Edge target "${edge.target}" does not match any node`,
      });
    }
    if (nodeIds.has(edge.source) && nodeIds.has(edge.target)) {
      adjacency.get(edge.source).push(edge.target);
    }
  }

  // Detect directed cycles via DFS 3-color marking (0=unvisited, 1=visiting, 2=visited)
  const state = new Map();
  let hasCycle = false;

  function dfs(nodeId) {
    if (hasCycle) return;
    state.set(nodeId, 1);
    for (const nextId of adjacency.get(nodeId) || []) {
      const nextState = state.get(nextId) || 0;
      if (nextState === 1) {
        hasCycle = true;
        return;
      }
      if (nextState === 0) {
        dfs(nextId);
      }
    }
    state.set(nodeId, 2);
  }

  for (const id of nodeIds) {
    if ((state.get(id) || 0) === 0) {
      dfs(id);
      if (hasCycle) break;
    }
  }

  if (hasCycle) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['edges'],
      message: 'Workflow graph contains a cycle; workflows must be a directed acyclic graph (DAG)',
    });
  }
}

export const createWorkflowSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Workflow name is required')
      .max(120, 'Workflow name cannot exceed 120 characters'),
    description: z
      .string()
      .trim()
      .max(500, 'Description cannot exceed 500 characters')
      .optional()
      .default(''),
    isActive: z.boolean().optional().default(true),
    nodes: z.array(workflowNodeSchema).optional().default([]),
    edges: z.array(workflowEdgeSchema).optional().default([]),
  })
  .superRefine((val, ctx) => {
    validateGraphStructure(val.nodes, val.edges, ctx);
  });

export function assertValidWorkflowGraph(nodes, edges) {
  const graphSchema = z
    .object({
      nodes: z.array(workflowNodeSchema),
      edges: z.array(workflowEdgeSchema),
    })
    .superRefine((val, ctx) => {
      validateGraphStructure(val.nodes, val.edges, ctx);
    });

  return graphSchema.safeParse({ nodes, edges });
}

export const updateWorkflowSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Workflow name is required')
    .max(120, 'Workflow name cannot exceed 120 characters')
    .optional(),
  description: z
    .string()
    .trim()
    .max(500, 'Description cannot exceed 500 characters')
    .optional(),
  isActive: z.boolean().optional(),
  nodes: z.array(workflowNodeSchema).optional(),
  edges: z.array(workflowEdgeSchema).optional(),
});
