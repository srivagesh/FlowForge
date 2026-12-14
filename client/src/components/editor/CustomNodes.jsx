import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  GitBranch,
  Globe,
  Loader2,
  Play,
  Terminal,
} from 'lucide-react';
import { useWorkflowStore } from '../../store/workflowStore.js';

const NODE_META = {
  trigger: {
    title: 'Trigger',
    icon: Play,
    accent: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300',
    badge: 'bg-emerald-500/20 text-emerald-300',
  },
  condition: {
    title: 'Condition',
    icon: GitBranch,
    accent: 'border-amber-500/50 bg-amber-500/10 text-amber-300',
    badge: 'bg-amber-500/20 text-amber-300',
  },
  httpRequest: {
    title: 'HTTP Request',
    icon: Globe,
    accent: 'border-sky-500/50 bg-sky-500/10 text-sky-300',
    badge: 'bg-sky-500/20 text-sky-300',
  },
  delay: {
    title: 'Delay',
    icon: Clock,
    accent: 'border-violet-500/50 bg-violet-500/10 text-violet-300',
    badge: 'bg-violet-500/20 text-violet-300',
  },
  action: {
    title: 'Action',
    icon: Terminal,
    accent: 'border-indigo-500/50 bg-indigo-500/10 text-indigo-300',
    badge: 'bg-indigo-500/20 text-indigo-300',
  },
};

function getNodeSubtitle(type, data = {}) {
  switch (type) {
    case 'trigger':
      return data.triggerType === 'webhook' ? 'Webhook endpoint' : 'Manual / Sample trigger';
    case 'condition':
      return data.field ? `${data.field} ${data.operator || 'equals'} ${data.value ?? ''}` : 'Configure condition';
    case 'httpRequest':
      return data.url ? `${data.method || 'GET'} ${data.url}` : 'Configure HTTP URL';
    case 'delay':
      return `Wait ${data.durationMs ?? 500} ms`;
    case 'action':
      return data.message || `${data.actionType || 'log'} action`;
    default:
      return '';
  }
}

function RuntimeStatusIcon({ status }) {
  if (status === 'running') return <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />;
  if (status === 'success') return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />;
  if (status === 'failed') return <AlertCircle className="h-3.5 w-3.5 text-rose-400" />;
  return null;
}

const FlowNodeCard = memo(function FlowNodeCard({ id, type, data, selected }) {
  const runtimeStatus = useWorkflowStore((s) => s.nodeStatuses[id]);
  const meta = NODE_META[type] || NODE_META.action;
  const Icon = meta.icon;

  const runtimeRing =
    runtimeStatus === 'running'
      ? 'ring-2 ring-sky-400/70'
      : runtimeStatus === 'success'
      ? 'ring-2 ring-emerald-400/70'
      : runtimeStatus === 'failed'
      ? 'ring-2 ring-rose-500/80'
      : '';

  return (
    <div
      className={`w-60 rounded-xl border bg-slate-900/95 shadow-xl transition-all ${
        selected ? 'border-indigo-400 ring-2 ring-indigo-500/40' : 'border-slate-700/80'
      } ${runtimeRing} ${runtimeStatus === 'skipped' ? 'opacity-50' : ''}`}
    >
      {type !== 'trigger' && (
        <Handle
          type="target"
          position={Position.Top}
          className="!h-3 !w-3 !bg-slate-300 !border-2 !border-slate-900"
        />
      )}

      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`p-1.5 rounded-lg border ${meta.accent}`}>
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{data?.label || meta.title}</p>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{meta.title}</p>
          </div>
        </div>
        <RuntimeStatusIcon status={runtimeStatus} />
      </div>

      <div className="px-3.5 py-2">
        <p className="text-xs text-slate-400 truncate">{getNodeSubtitle(type, data)}</p>
      </div>

      {type === 'condition' ? (
        <div className="relative h-5 border-t border-slate-800/80 flex items-center justify-between px-6 text-[10px] font-semibold">
          <span className="text-emerald-400">TRUE</span>
          <span className="text-rose-400">FALSE</span>
          <Handle
            type="source"
            id="true"
            position={Position.Bottom}
            style={{ left: '28%' }}
            className="!h-3 !w-3 !bg-emerald-400 !border-2 !border-slate-900"
          />
          <Handle
            type="source"
            id="false"
            position={Position.Bottom}
            style={{ left: '72%' }}
            className="!h-3 !w-3 !bg-rose-400 !border-2 !border-slate-900"
          />
        </div>
      ) : (
        <Handle
          type="source"
          position={Position.Bottom}
          className="!h-3 !w-3 !bg-indigo-400 !border-2 !border-slate-900"
        />
      )}
    </div>
  );
});

export const nodeTypes = {
  trigger: FlowNodeCard,
  condition: FlowNodeCard,
  httpRequest: FlowNodeCard,
  delay: FlowNodeCard,
  action: FlowNodeCard,
};
