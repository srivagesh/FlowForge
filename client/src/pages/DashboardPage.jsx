import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Copy,
  Edit3,
  Loader2,
  Play,
  Plus,
  Power,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { workflowApi } from '../api/workflowApi.js';
import { getApiErrorMessage } from '../api/client.js';
import { StatsCards } from '../components/dashboard/StatsCards.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';

export function DashboardPage() {
  const navigate = useNavigate();

  const [workflows, setWorkflows] = useState([]);
  const [stats, setStats] = useState(null);
  const [recentExecutions, setRecentExecutions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'all') params.status = statusFilter;

      const data = await workflowApi.list(params);
      setWorkflows(data.workflows || []);
      setStats(data.stats || null);
      setRecentExecutions(data.recentExecutions || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load dashboard'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const created = await workflowApi.create({
        name: newName.trim(),
        description: newDesc.trim(),
      });
      setShowCreateModal(false);
      setNewName('');
      setNewDesc('');
      navigate(`/workflows/${created._id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create workflow'));
    } finally {
      setCreating(false);
    }
  };

  const handleSeedSamples = async () => {
    setBusyId('seed');
    setNotice('');
    try {
      const result = await workflowApi.seedSamples();
      setNotice(
        result.insertedCount > 0
          ? `Added ${result.insertedCount} sample workflow(s) to your workspace.`
          : 'All sample workflows are already in your workspace.'
      );
      await loadDashboard();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load sample workflows'));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (id) => {
    setBusyId(id);
    try {
      await workflowApi.toggle(id);
      await loadDashboard();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to toggle workflow'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (id) => {
    setBusyId(id);
    try {
      await workflowApi.duplicate(id);
      setNotice('Workflow duplicated.');
      await loadDashboard();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to duplicate workflow'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (wf) => {
    if (!window.confirm(`Delete workflow "${wf.name}" and its execution history?`)) {
      return;
    }
    setBusyId(wf._id);
    try {
      await workflowApi.remove(wf._id);
      setNotice(`Deleted "${wf.name}".`);
      await loadDashboard();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete workflow'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRunNow = async (wf) => {
    setBusyId(wf._id);
    try {
      const execution = await workflowApi.execute(wf._id, { testRun: true });
      navigate(`/executions?selected=${execution._id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to trigger workflow'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Automation Dashboard</h1>
          <p className="text-sm text-slate-400">
            Create, connect, execute, and monitor automated workflows
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSeedSamples}
            disabled={busyId === 'seed'}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
          >
            {busyId === 'seed' ? (
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
            ) : (
              <Sparkles className="h-4 w-4 text-indigo-400" />
            )}
            <span>Load Sample Workflows</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>New Workflow</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      <StatsCards stats={stats} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search workflows..."
                className="w-full rounded-lg border border-slate-800 bg-slate-900 pl-9 pr-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
              {['all', 'active', 'inactive'].map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setStatusFilter(option)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                    statusFilter === option
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-12 flex items-center justify-center text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin mr-2 text-indigo-400" />
              Loading workflows...
            </div>
          ) : workflows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center space-y-3">
              <p className="text-base font-medium text-slate-200">No workflows found</p>
              <p className="text-sm text-slate-400">
                Create a new visual workflow or click &ldquo;Load Sample Workflows&rdquo; to explore templates.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {workflows.map((wf) => (
                <div
                  key={wf._id}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 hover:border-slate-700 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <Link
                          to={`/workflows/${wf._id}`}
                          className="text-base font-semibold text-white hover:text-indigo-300 truncate"
                        >
                          {wf.name}
                        </Link>
                        <StatusBadge status={wf.isActive ? 'active' : 'inactive'} />
                      </div>
                      {wf.description && (
                        <p className="text-sm text-slate-400 line-clamp-2">{wf.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
                        <span>{wf.nodes?.length || 0} nodes</span>
                        <span>{wf.stats?.totalRuns || 0} runs</span>
                        <span>
                          {wf.stats?.successRuns || 0} passed / {wf.stats?.failedRuns || 0} failed
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRunNow(wf)}
                        disabled={busyId === wf._id}
                        title="Run workflow"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition-colors cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Run</span>
                      </button>

                      <Link
                        to={`/workflows/${wf._id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 px-2.5 py-1.5 text-xs font-medium text-indigo-300 transition-colors"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleToggle(wf._id)}
                        disabled={busyId === wf._id}
                        title={wf.isActive ? 'Deactivate' : 'Activate'}
                        className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        <Power className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDuplicate(wf._id)}
                        disabled={busyId === wf._id}
                        title="Duplicate workflow"
                        className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        <Copy className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(wf)}
                        disabled={busyId === wf._id}
                        title="Delete workflow"
                        className="p-1.5 rounded-lg border border-slate-800 hover:bg-rose-500/15 hover:border-rose-500/30 text-slate-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Recent Executions
            </h2>
            <Link to="/executions" className="text-xs font-medium text-indigo-400 hover:text-indigo-300">
              View all
            </Link>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 divide-y divide-slate-800">
            {recentExecutions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No workflow runs yet. Trigger a workflow to see live execution logs.
              </div>
            ) : (
              recentExecutions.map((exec) => (
                <Link
                  key={exec._id}
                  to={`/executions?selected=${exec._id}`}
                  className="block p-4 hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-200 truncate">
                      {exec.workflowName}
                    </span>
                    <StatusBadge status={exec.status} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                    <span className="capitalize">{exec.triggerType} trigger</span>
                    <span>{exec.durationMs ? `${exec.durationMs}ms` : '—'}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </aside>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4">
            <h2 className="text-lg font-bold text-white">Create New Workflow</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-300" htmlFor="wf-name">
                  Workflow Name
                </label>
                <input
                  id="wf-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Customer Onboarding Flow"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-300" htmlFor="wf-desc">
                  Description (optional)
                </label>
                <textarea
                  id="wf-desc"
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Describe what this automation does..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Create & Open Editor</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
