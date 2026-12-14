import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Loader2,
  Play,
  Power,
  Save,
  Terminal,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore.js';
import { useWorkflowStore } from '../store/workflowStore.js';
import { nodeTypes } from '../components/editor/CustomNodes.jsx';
import { NodePalette } from '../components/editor/NodePalette.jsx';
import { NodeInspector } from '../components/editor/NodeInspector.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { getSocket } from '../utils/socket.js';

function EditorCanvas() {
  const reactFlowWrapper = useRef(null);
  const { screenToFlowPosition } = useReactFlow();

  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);
  const onNodesChange = useWorkflowStore((s) => s.onNodesChange);
  const onEdgesChange = useWorkflowStore((s) => s.onEdgesChange);
  const onConnect = useWorkflowStore((s) => s.onConnect);
  const addNode = useWorkflowStore((s) => s.addNode);
  const selectNode = useWorkflowStore((s) => s.selectNode);

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event) => {
      event.preventDefault();
      const type = event.dataTransfer.getData('application/reactflow');
      if (!type) return;

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      addNode(type, position);
    },
    [addNode, screenToFlowPosition]
  );

  return (
    <div ref={reactFlowWrapper} className="flex-1 h-full bg-slate-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onNodeClick={(_evt, node) => selectNode(node.id)}
        onPaneClick={() => selectNode(null)}
        fitView
        colorMode="dark"
        deleteKeyCode={['Backspace', 'Delete']}
        defaultEdgeOptions={{ type: 'smoothstep' }}
      >
        <Background color="#1e293b" gap={20} />
        <Controls className="!bg-slate-900 !border-slate-800" />
        <MiniMap
          nodeColor="#4f46e5"
          maskColor="rgba(2, 6, 23, 0.75)"
          className="!bg-slate-900 !border !border-slate-800"
        />
      </ReactFlow>
    </div>
  );
}

export function WorkflowEditorPage() {
  const { id } = useParams();
  const token = useAuthStore((s) => s.token);

  const workflow = useWorkflowStore((s) => s.workflow);
  const isDirty = useWorkflowStore((s) => s.isDirty);
  const loading = useWorkflowStore((s) => s.loading);
  const saving = useWorkflowStore((s) => s.saving);
  const running = useWorkflowStore((s) => s.running);
  const error = useWorkflowStore((s) => s.error);
  const notice = useWorkflowStore((s) => s.notice);
  const activeExecution = useWorkflowStore((s) => s.activeExecution);

  const loadWorkflow = useWorkflowStore((s) => s.loadWorkflow);
  const setWorkflowMeta = useWorkflowStore((s) => s.setWorkflowMeta);
  const saveWorkflow = useWorkflowStore((s) => s.saveWorkflow);
  const toggleActive = useWorkflowStore((s) => s.toggleActive);
  const runWorkflow = useWorkflowStore((s) => s.runWorkflow);
  const refreshExecution = useWorkflowStore((s) => s.refreshExecution);
  const applyExecutionEvent = useWorkflowStore((s) => s.applyExecutionEvent);

  const [showLogsDrawer, setShowLogsDrawer] = useState(false);

  useEffect(() => {
    loadWorkflow(id);
  }, [id, loadWorkflow]);

  useEffect(() => {
    const socket = getSocket(token);
    if (!socket) return undefined;

    const events = ['execution:started', 'node:started', 'node:completed', 'node:failed', 'execution:finished'];
    const handlers = events.map((evt) => {
      const handler = (payload) => applyExecutionEvent(evt, payload);
      socket.on(evt, handler);
      return { evt, handler };
    });

    return () => {
      for (const { evt, handler } of handlers) {
        socket.off(evt, handler);
      }
    };
  }, [token, applyExecutionEvent]);

  // Polling fallback when Socket.IO is unavailable (e.g., serverless environments) or while running
  useEffect(() => {
    if (!activeExecution) return undefined;
    if (activeExecution.status === 'success' || activeExecution.status === 'failed') {
      return undefined;
    }

    const timer = setInterval(() => {
      refreshExecution(activeExecution._id);
    }, 1000);

    return () => clearInterval(timer);
  }, [activeExecution, refreshExecution]);

  const handleRun = async () => {
    setShowLogsDrawer(true);
    await runWorkflow();
  };

  if (loading) {
    return (
      <div className="h-screen bg-slate-950 flex items-center justify-center text-slate-300">
        <Loader2 className="h-5 w-5 animate-spin mr-2 text-indigo-400" />
        <span>Loading workflow canvas...</span>
      </div>
    );
  }

  if (!workflow) {
    return (
      <div className="h-screen bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-300">
        <p className="text-rose-300">{error || 'Workflow not found'}</p>
        <Link to="/dashboard" className="text-sm text-indigo-400 hover:underline">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      <header className="h-14 shrink-0 border-b border-slate-800 bg-slate-950 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>

          <input
            type="text"
            value={workflow.name}
            onChange={(e) => setWorkflowMeta({ name: e.target.value })}
            aria-label="Workflow name"
            className="bg-transparent border border-transparent hover:border-slate-800 focus:border-indigo-500 rounded-md px-2 py-1 text-sm font-semibold text-white focus:outline-none min-w-0 max-w-xs"
          />

          <StatusBadge status={workflow.isActive ? 'active' : 'inactive'} />
          {isDirty && (
            <span className="text-[11px] font-medium text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full">
              Unsaved changes
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {error && <span className="hidden md:inline text-xs text-rose-400">{error}</span>}
          {!error && notice && (
            <span className="hidden md:inline text-xs text-emerald-400">{notice}</span>
          )}

          <button
            type="button"
            onClick={toggleActive}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Power className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {workflow.isActive ? 'Deactivate' : 'Activate'}
            </span>
          </button>

          <button
            type="button"
            onClick={saveWorkflow}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-600/20 hover:bg-indigo-600/30 px-3 py-1.5 text-xs font-semibold text-indigo-200 cursor-pointer"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? 'Running...' : 'Run Workflow'}</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <NodePalette />
        <ReactFlowProvider>
          <EditorCanvas />
        </ReactFlowProvider>
        <NodeInspector />
      </div>

      {activeExecution && (
        <div className="border-t border-slate-800 bg-slate-900/95 shrink-0">
          <div className="px-4 py-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowLogsDrawer((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <Terminal className="h-3.5 w-3.5 text-indigo-400" />
              <span>Latest Run</span>
              <StatusBadge status={activeExecution.status} />
              {activeExecution.durationMs ? (
                <span className="text-slate-400 font-normal">({activeExecution.durationMs}ms)</span>
              ) : null}
              {showLogsDrawer ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>

            <Link
              to={`/executions?selected=${activeExecution._id}`}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              Open Full Execution Trace &rarr;
            </Link>
          </div>

          {showLogsDrawer && (
            <div className="max-h-48 overflow-y-auto border-t border-slate-800 px-4 py-2.5 font-mono text-xs space-y-1 bg-slate-950/90">
              {(activeExecution.logs || []).length === 0 ? (
                <p className="text-slate-500">Execution queued...</p>
              ) : (
                activeExecution.logs.map((log, idx) => (
                  <div
                    key={idx}
                    className={
                      log.level === 'error'
                        ? 'text-rose-400'
                        : log.level === 'warn'
                        ? 'text-amber-300'
                        : 'text-slate-300'
                    }
                  >
                    <span className="text-slate-500 mr-2">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                    {log.nodeId && <span className="text-indigo-400 mr-2">[{log.nodeId}]</span>}
                    <span>{log.message}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
