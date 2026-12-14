import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import { executionApi } from '../api/executionApi.js';
import { getApiErrorMessage } from '../api/client.js';
import { useAuthStore } from '../store/authStore.js';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { getSocket } from '../utils/socket.js';

export function ExecutionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('selected');
  const token = useAuthStore((s) => s.token);

  const [executions, setExecutions] = useState([]);
  const [selectedExecution, setSelectedExecution] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState('');

  const loadList = useCallback(async () => {
    try {
      setError('');
      const params = { limit: 30 };
      if (statusFilter !== 'all') params.status = statusFilter;
      const data = await executionApi.list(params);
      setExecutions(data.executions || []);
      if (!selectedId && data.executions?.length > 0) {
        setSearchParams({ selected: data.executions[0]._id }, { replace: true });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load executions'));
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter, selectedId, setSearchParams]);

  const loadDetail = useCallback(async (id) => {
    if (!id) {
      setSelectedExecution(null);
      return;
    }
    setLoadingDetail(true);
    try {
      const exec = await executionApi.get(id);
      setSelectedExecution(exec);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load execution details'));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    const socket = getSocket(token);
    if (!socket) return undefined;

    const handleLiveUpdate = (payload) => {
      loadList();
      if (selectedId && String(payload.executionId) === String(selectedId)) {
        loadDetail(selectedId);
      }
    };

    socket.on('execution:started', handleLiveUpdate);
    socket.on('execution:finished', handleLiveUpdate);
    socket.on('node:completed', handleLiveUpdate);
    socket.on('node:failed', handleLiveUpdate);

    return () => {
      socket.off('execution:started', handleLiveUpdate);
      socket.off('execution:finished', handleLiveUpdate);
      socket.off('node:completed', handleLiveUpdate);
      socket.off('node:failed', handleLiveUpdate);
    };
  }, [token, selectedId, loadList, loadDetail]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Execution History & Logs</h1>
          <p className="text-sm text-slate-400">
            Inspect per-node step payloads, timings, and realtime execution logs
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
            {['all', 'success', 'failed', 'running', 'queued'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setStatusFilter(opt)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize cursor-pointer ${
                  statusFilter === opt
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              loadList();
              if (selectedId) loadDetail(selectedId);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
          {loadingList ? (
            <div className="p-10 flex items-center justify-center text-slate-400 text-sm">
              <Loader2 className="h-4 w-4 animate-spin mr-2 text-indigo-400" />
              Loading executions...
            </div>
          ) : executions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              No executions recorded yet. Run a workflow from the Dashboard or Editor.
            </div>
          ) : (
            <div className="divide-y divide-slate-800 max-h-[70vh] overflow-y-auto">
              {executions.map((exec) => {
                const isSelected = exec._id === selectedId;
                return (
                  <button
                    key={exec._id}
                    type="button"
                    onClick={() => setSearchParams({ selected: exec._id })}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-indigo-600/15 border-l-2 border-l-indigo-500' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {exec.workflowName}
                      </span>
                      <StatusBadge status={exec.status} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                      <span className="capitalize">
                        {exec.triggerType} · {exec.queueDriver || 'in-process'}
                      </span>
                      <span>
                        {exec.durationMs ? `${exec.durationMs}ms · ` : ''}
                        {new Date(exec.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-6">
          {!selectedId ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Select an execution on the left to inspect its steps and logs.
            </div>
          ) : loadingDetail && !selectedExecution ? (
            <div className="py-16 flex items-center justify-center text-slate-400 text-sm">
              <Loader2 className="h-4 w-4 animate-spin mr-2 text-indigo-400" />
              Loading trace...
            </div>
          ) : selectedExecution ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-bold text-white">
                      {selectedExecution.workflowName}
                    </h2>
                    <StatusBadge status={selectedExecution.status} />
                  </div>
                  <p className="text-xs text-slate-400 mt-1 font-mono">
                    ID: {selectedExecution._id} · Trigger: {selectedExecution.triggerType} ·
                    Duration: {selectedExecution.durationMs ?? 0}ms
                  </p>
                </div>

                <Link
                  to={`/workflows/${selectedExecution.workflow}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Workflow</span>
                </Link>
              </div>

              {selectedExecution.error && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{selectedExecution.error}</span>
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Node Steps ({selectedExecution.steps?.length || 0})
                </h3>
                <div className="space-y-2.5">
                  {(selectedExecution.steps || []).map((step) => (
                    <details
                      key={step.nodeId}
                      open={step.status === 'failed'}
                      className="rounded-lg border border-slate-800 bg-slate-950/70 overflow-hidden"
                    >
                      <summary className="px-3.5 py-2.5 flex items-center justify-between cursor-pointer hover:bg-slate-900/60">
                        <div className="flex items-center gap-2.5">
                          {step.status === 'success' ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          ) : step.status === 'failed' ? (
                            <AlertCircle className="h-4 w-4 text-rose-400" />
                          ) : (
                            <Clock className="h-4 w-4 text-slate-500" />
                          )}
                          <span className="text-xs font-semibold text-white">
                            {step.label || step.nodeId}
                          </span>
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                            {step.nodeType}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400">{step.durationMs || 0}ms</span>
                          <StatusBadge status={step.status} />
                        </div>
                      </summary>

                      <div className="border-t border-slate-800 p-3 space-y-2.5 text-xs">
                        {step.error && (
                          <div className="text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded p-2 font-mono">
                            Error: {step.error}
                          </div>
                        )}
                        {step.input !== null && step.input !== undefined && (
                          <div>
                            <p className="text-[11px] font-semibold text-slate-400 mb-1">Input</p>
                            <pre className="rounded bg-slate-900 p-2 font-mono text-[11px] text-slate-300 overflow-x-auto">
                              {JSON.stringify(step.input, null, 2)}
                            </pre>
                          </div>
                        )}
                        {step.output !== null && step.output !== undefined && (
                          <div>
                            <p className="text-[11px] font-semibold text-slate-400 mb-1">Output</p>
                            <pre className="rounded bg-slate-900 p-2 font-mono text-[11px] text-emerald-300 overflow-x-auto">
                              {JSON.stringify(step.output, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    </details>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Terminal className="h-3.5 w-3.5" />
                  <span>Execution Logs</span>
                </h3>
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs space-y-1 max-h-60 overflow-y-auto">
                  {(selectedExecution.logs || []).map((log, i) => (
                    <div
                      key={i}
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
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
