import { useEffect, useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { useWorkflowStore } from '../../store/workflowStore.js';

function JsonTextarea({ label, value, onValidChange }) {
  const [text, setText] = useState(() => JSON.stringify(value ?? {}, null, 2));
  const [parseError, setParseError] = useState('');

  useEffect(() => {
    setText(JSON.stringify(value ?? {}, null, 2));
    setParseError('');
  }, [value]);

  const handleChange = (e) => {
    const raw = e.target.value;
    setText(raw);
    try {
      const parsed = raw.trim() ? JSON.parse(raw) : {};
      setParseError('');
      onValidChange(parsed);
    } catch {
      setParseError('Invalid JSON syntax');
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-slate-300">{label}</label>
      <textarea
        rows={5}
        value={text}
        onChange={handleChange}
        spellCheck={false}
        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
      />
      {parseError && <p className="text-[11px] text-rose-400">{parseError}</p>}
    </div>
  );
}

export function NodeInspector() {
  const workflow = useWorkflowStore((s) => s.workflow);
  const nodes = useWorkflowStore((s) => s.nodes);
  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId);
  const updateNodeData = useWorkflowStore((s) => s.updateNodeData);
  const deleteNode = useWorkflowStore((s) => s.deleteNode);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  if (!selectedNode) {
    return (
      <aside className="w-80 shrink-0 border-l border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-center text-center">
        <p className="text-sm font-medium text-slate-300">No Node Selected</p>
        <p className="text-xs text-slate-500 mt-1">
          Click any node on the canvas to inspect and edit its configuration.
        </p>
      </aside>
    );
  }

  const data = selectedNode.data || {};
  const apiBase =
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD ? `${window.location.origin}/api` : 'http://localhost:5000/api');
  const webhookUrl =
    workflow && workflow.webhookToken
      ? `${apiBase}/webhooks/${workflow._id}/${workflow.webhookToken}`
      : '';

  const copyWebhook = () => {
    if (!webhookUrl) return;
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 1800);
  };

  return (
    <aside className="w-80 shrink-0 border-l border-slate-800 bg-slate-900/70 p-4 flex flex-col gap-4 overflow-y-auto">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
            {selectedNode.type}
          </span>
          <p className="text-xs text-slate-500 font-mono">{selectedNode.id}</p>
        </div>

        <button
          type="button"
          onClick={() => deleteNode(selectedNode.id)}
          title="Delete node"
          className="p-1.5 rounded-lg border border-slate-800 hover:bg-rose-500/15 hover:border-rose-500/30 text-slate-400 hover:text-rose-300 cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-slate-300">Node Label</label>
        <input
          type="text"
          value={data.label || ''}
          onChange={(e) => updateNodeData(selectedNode.id, { label: e.target.value })}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {selectedNode.type === 'trigger' && (
        <>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Trigger Type</label>
            <select
              value={data.triggerType || 'manual'}
              onChange={(e) => updateNodeData(selectedNode.id, { triggerType: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="manual">Manual / Test Run</option>
              <option value="webhook">Webhook (POST)</option>
            </select>
          </div>

          {webhookUrl && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Webhook URL</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={webhookUrl}
                  className="flex-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-400"
                />
                <button
                  type="button"
                  onClick={copyWebhook}
                  className="p-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  title="Copy webhook URL"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
              {copiedWebhook && <p className="text-[11px] text-emerald-400">Copied!</p>}
            </div>
          )}

          <JsonTextarea
            label="Sample Trigger Payload (JSON)"
            value={data.samplePayload || {}}
            onValidChange={(parsed) => updateNodeData(selectedNode.id, { samplePayload: parsed })}
          />
        </>
      )}

      {selectedNode.type === 'condition' && (
        <>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Field Path</label>
            <input
              type="text"
              value={data.field || ''}
              onChange={(e) => updateNodeData(selectedNode.id, { field: e.target.value })}
              placeholder="e.g. trigger.plan or steps.http-1.status"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Operator</label>
            <select
              value={data.operator || 'equals'}
              onChange={(e) => updateNodeData(selectedNode.id, { operator: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="equals">Equals (==)</option>
              <option value="notEquals">Not Equals (!=)</option>
              <option value="contains">Contains</option>
              <option value="gt">Greater Than (&gt;)</option>
              <option value="lt">Less Than (&lt;)</option>
              <option value="gte">Greater or Equal (&gt;=)</option>
              <option value="lte">Less or Equal (&lt;=)</option>
              <option value="exists">Exists (Non-empty)</option>
            </select>
          </div>

          {data.operator !== 'exists' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Comparison Value</label>
              <input
                type="text"
                value={data.value ?? ''}
                onChange={(e) => updateNodeData(selectedNode.id, { value: e.target.value })}
                placeholder="Expected value"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}
        </>
      )}

      {selectedNode.type === 'httpRequest' && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Method</label>
              <select
                value={data.method || 'GET'}
                onChange={(e) => updateNodeData(selectedNode.id, { method: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              >
                {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2 space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Timeout (ms)</label>
              <input
                type="number"
                min={500}
                max={30000}
                value={data.timeoutMs ?? 5000}
                onChange={(e) =>
                  updateNodeData(selectedNode.id, { timeoutMs: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">URL</label>
            <input
              type="text"
              value={data.url || ''}
              onChange={(e) => updateNodeData(selectedNode.id, { url: e.target.value })}
              placeholder="https://api.example.com/resource"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <JsonTextarea
            label="Headers (JSON)"
            value={data.headers || {}}
            onValidChange={(parsed) => updateNodeData(selectedNode.id, { headers: parsed })}
          />

          {!['GET', 'HEAD'].includes((data.method || 'GET').toUpperCase()) && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Request Body</label>
              <textarea
                rows={4}
                value={typeof data.body === 'object' ? JSON.stringify(data.body, null, 2) : data.body || ''}
                onChange={(e) => updateNodeData(selectedNode.id, { body: e.target.value })}
                placeholder='{"hello": "{{trigger.name}}"}'
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}
        </>
      )}

      {selectedNode.type === 'delay' && (
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">Duration (milliseconds)</label>
          <input
            type="number"
            min={0}
            max={60000}
            step={100}
            value={data.durationMs ?? 500}
            onChange={(e) =>
              updateNodeData(selectedNode.id, { durationMs: Number(e.target.value) })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
          />
          <p className="text-[11px] text-slate-500">Maximum 60,000 ms (60 seconds) per delay node.</p>
        </div>
      )}

      {selectedNode.type === 'action' && (
        <>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Action Type</label>
            <select
              value={data.actionType || 'log'}
              onChange={(e) => updateNodeData(selectedNode.id, { actionType: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="log">Log Message</option>
              <option value="transform">Transform Data</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Message Template</label>
            <textarea
              rows={3}
              value={data.message || ''}
              onChange={(e) => updateNodeData(selectedNode.id, { message: e.target.value })}
              placeholder="Processed {{trigger.user.email}}"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <JsonTextarea
            label="Output Payload (JSON)"
            value={data.payload || {}}
            onValidChange={(parsed) => updateNodeData(selectedNode.id, { payload: parsed })}
          />
        </>
      )}
    </aside>
  );
}
