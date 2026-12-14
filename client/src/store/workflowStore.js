import { create } from 'zustand';
import { addEdge, applyEdgeChanges, applyNodeChanges } from '@xyflow/react';
import { workflowApi } from '../api/workflowApi.js';
import { executionApi } from '../api/executionApi.js';
import { getApiErrorMessage } from '../api/client.js';

const NODE_DEFAULTS = {
  trigger: () => ({
    label: 'Workflow Trigger',
    triggerType: 'manual',
    samplePayload: { message: 'Hello FlowForge' },
  }),
  condition: () => ({
    label: 'Condition Branch',
    field: 'trigger.status',
    operator: 'equals',
    value: 'ok',
  }),
  httpRequest: () => ({
    label: 'HTTP Request',
    method: 'GET',
    url: 'https://jsonplaceholder.typicode.com/todos/1',
    headers: { Accept: 'application/json' },
    body: '',
    timeoutMs: 5000,
  }),
  delay: () => ({
    label: 'Delay',
    durationMs: 500,
  }),
  action: () => ({
    label: 'Action',
    actionType: 'log',
    message: 'Completed step with {{trigger.message}}',
    payload: {},
  }),
};

export const useWorkflowStore = create((set, get) => ({
  workflow: null,
  nodes: [],
  edges: [],
  selectedNodeId: null,
  isDirty: false,
  loading: false,
  saving: false,
  running: false,
  error: '',
  notice: '',
  activeExecution: null,
  nodeStatuses: {},

  clearMessages: () => set({ error: '', notice: '' }),

  loadWorkflow: async (id) => {
    set({
      loading: true,
      error: '',
      notice: '',
      selectedNodeId: null,
      activeExecution: null,
      nodeStatuses: {},
    });
    try {
      const wf = await workflowApi.get(id);
      set({
        workflow: wf,
        nodes: wf.nodes || [],
        edges: wf.edges || [],
        isDirty: false,
        loading: false,
      });
    } catch (err) {
      set({ error: getApiErrorMessage(err, 'Failed to load workflow'), loading: false });
    }
  },

  setWorkflowMeta: (patch) => {
    const current = get().workflow;
    if (!current) return;
    set({ workflow: { ...current, ...patch }, isDirty: true });
  },

  onNodesChange: (changes) => {
    set({
      nodes: applyNodeChanges(changes, get().nodes),
      isDirty: true,
    });
  },

  onEdgesChange: (changes) => {
    set({
      edges: applyEdgeChanges(changes, get().edges),
      isDirty: true,
    });
  },

  onConnect: (connection) => {
    if (connection.source === connection.target) return;
    const label =
      connection.sourceHandle === 'true' || connection.sourceHandle === 'false'
        ? connection.sourceHandle
        : '';
    const nextEdge = {
      ...connection,
      id: `e-${connection.source}-${connection.sourceHandle || 'out'}-${connection.target}-${Date.now()}`,
      type: 'smoothstep',
      label,
    };
    set({
      edges: addEdge(nextEdge, get().edges),
      isDirty: true,
    });
  },

  selectNode: (nodeId) => set({ selectedNodeId: nodeId }),

  addNode: (type, position) => {
    const currentNodes = get().nodes;
    if (type === 'trigger' && currentNodes.some((n) => n.type === 'trigger')) {
      set({ error: 'A workflow can only have one Trigger node.' });
      return null;
    }

    const id = `${type}-${Date.now().toString(36)}`;
    const defaultData = NODE_DEFAULTS[type] ? NODE_DEFAULTS[type]() : { label: type };
    const newNode = {
      id,
      type,
      position: position || { x: 240, y: 120 + currentNodes.length * 90 },
      data: defaultData,
    };

    set({
      nodes: [...currentNodes, newNode],
      selectedNodeId: id,
      isDirty: true,
      error: '',
    });
    return newNode;
  },

  updateNodeData: (nodeId, patch) => {
    set({
      nodes: get().nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, ...patch } } : node
      ),
      isDirty: true,
    });
  },

  deleteNode: (nodeId) => {
    set({
      nodes: get().nodes.filter((n) => n.id !== nodeId),
      edges: get().edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      selectedNodeId: get().selectedNodeId === nodeId ? null : get().selectedNodeId,
      isDirty: true,
    });
  },

  saveWorkflow: async () => {
    const { workflow, nodes, edges } = get();
    if (!workflow) return null;
    set({ saving: true, error: '', notice: '' });
    try {
      const updated = await workflowApi.update(workflow._id, {
        name: workflow.name,
        description: workflow.description,
        isActive: workflow.isActive,
        nodes: nodes.map((n) => ({
          id: n.id,
          type: n.type,
          position: n.position,
          data: n.data || {},
        })),
        edges: edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle || null,
          targetHandle: e.targetHandle || null,
          label: e.label || '',
          type: e.type || 'smoothstep',
        })),
      });
      set({
        workflow: updated,
        nodes: updated.nodes || [],
        edges: updated.edges || [],
        isDirty: false,
        saving: false,
        notice: 'Workflow saved.',
      });
      return updated;
    } catch (err) {
      set({ error: getApiErrorMessage(err, 'Failed to save workflow'), saving: false });
      return null;
    }
  },

  toggleActive: async () => {
    const { workflow } = get();
    if (!workflow) return;
    try {
      const updated = await workflowApi.toggle(workflow._id);
      set({
        workflow: updated,
        notice: updated.isActive ? 'Workflow activated.' : 'Workflow deactivated.',
      });
    } catch (err) {
      set({ error: getApiErrorMessage(err, 'Failed to toggle workflow status') });
    }
  },

  runWorkflow: async (customPayload = {}) => {
    const { isDirty, saveWorkflow, workflow } = get();
    if (!workflow) return null;

    set({ running: true, error: '', notice: '', nodeStatuses: {} });

    if (isDirty) {
      const saved = await saveWorkflow();
      if (!saved) {
        set({ running: false });
        return null;
      }
    }

    try {
      const execution = await workflowApi.execute(workflow._id, {
        payload: customPayload,
        testRun: true,
      });
      set({ activeExecution: execution });
      return execution;
    } catch (err) {
      set({
        error: getApiErrorMessage(err, 'Failed to execute workflow'),
        running: false,
      });
      return null;
    }
  },

  refreshExecution: async (executionId) => {
    try {
      const exec = await executionApi.get(executionId);
      const statusMap = {};
      for (const step of exec.steps || []) {
        statusMap[step.nodeId] = step.status;
      }
      set({
        activeExecution: exec,
        nodeStatuses: statusMap,
        running: exec.status === 'queued' || exec.status === 'running',
      });
      return exec;
    } catch {
      return null;
    }
  },

  applyExecutionEvent: (eventName, payload) => {
    const { activeExecution } = get();
    if (!activeExecution || String(activeExecution._id) !== String(payload.executionId)) {
      return;
    }

    if (eventName === 'node:started') {
      set((state) => ({
        nodeStatuses: { ...state.nodeStatuses, [payload.nodeId]: 'running' },
      }));
    } else if (eventName === 'node:completed') {
      set((state) => ({
        nodeStatuses: { ...state.nodeStatuses, [payload.nodeId]: 'success' },
      }));
    } else if (eventName === 'node:failed') {
      set((state) => ({
        nodeStatuses: { ...state.nodeStatuses, [payload.nodeId]: 'failed' },
      }));
    } else if (eventName === 'execution:finished') {
      get().refreshExecution(payload.executionId);
    }
  },
}));
