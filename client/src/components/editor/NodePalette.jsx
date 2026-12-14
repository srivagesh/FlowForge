import { Clock, GitBranch, Globe, Play, Plus, Terminal } from 'lucide-react';
import { useWorkflowStore } from '../../store/workflowStore.js';

const PALETTE_ITEMS = [
  {
    type: 'trigger',
    label: 'Trigger',
    description: 'Manual or webhook entry point',
    icon: Play,
    color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  },
  {
    type: 'condition',
    label: 'Condition',
    description: 'True / False branching rule',
    icon: GitBranch,
    color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
  },
  {
    type: 'httpRequest',
    label: 'HTTP Request',
    description: 'Call external REST APIs',
    icon: Globe,
    color: 'text-sky-400 bg-sky-500/10 border-sky-500/30',
  },
  {
    type: 'delay',
    label: 'Delay',
    description: 'Pause before next node',
    icon: Clock,
    color: 'text-violet-400 bg-violet-500/10 border-violet-500/30',
  },
  {
    type: 'action',
    label: 'Action',
    description: 'Log or transform output JSON',
    icon: Terminal,
    color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
  },
];

export function NodePalette() {
  const nodes = useWorkflowStore((s) => s.nodes);
  const addNode = useWorkflowStore((s) => s.addNode);
  const hasTrigger = nodes.some((n) => n.type === 'trigger');

  const onDragStart = (event, nodeType) => {
    event.dataTransfer.setData('application/reactflow', nodeType);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside className="w-64 shrink-0 border-r border-slate-800 bg-slate-900/70 p-4 flex flex-col gap-3 overflow-y-auto">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Node Palette
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">Drag onto canvas or click +</p>
      </div>

      <div className="space-y-2.5">
        {PALETTE_ITEMS.map((item) => {
          const Icon = item.icon;
          const disabled = item.type === 'trigger' && hasTrigger;

          return (
            <div
              key={item.type}
              draggable={!disabled}
              onDragStart={(e) => !disabled && onDragStart(e, item.type)}
              className={`rounded-xl border border-slate-800 bg-slate-950/80 p-3 flex items-center justify-between gap-2 transition-colors ${
                disabled
                  ? 'opacity-45 cursor-not-allowed'
                  : 'hover:border-slate-700 cursor-grab active:cursor-grabbing'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`p-2 rounded-lg border shrink-0 ${item.color}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-200">{item.label}</p>
                  <p className="text-[11px] text-slate-500 truncate">{item.description}</p>
                </div>
              </div>

              <button
                type="button"
                disabled={disabled}
                onClick={() => addNode(item.type)}
                title={disabled ? 'Workflow already has a trigger node' : `Add ${item.label}`}
                className="p-1 rounded-md hover:bg-slate-800 text-slate-400 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-auto rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-[11px] text-slate-400 space-y-1">
        <p className="font-semibold text-slate-300">Template Tips</p>
        <p>
          Reference upstream outputs using{' '}
          <code className="text-indigo-300">{'{{trigger.field}}'}</code> or{' '}
          <code className="text-indigo-300">{'{{steps.nodeId.data}}'}</code>.
        </p>
      </div>
    </aside>
  );
}
