import { Activity, CheckCircle2, Layers, Zap } from 'lucide-react';

export function StatsCards({ stats }) {
  const cards = [
    {
      label: 'Total Workflows',
      value: stats?.totalWorkflows ?? 0,
      icon: Layers,
      accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
    },
    {
      label: 'Active Workflows',
      value: stats?.activeWorkflows ?? 0,
      icon: Zap,
      accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      label: 'Total Executions',
      value: stats?.totalExecutions ?? 0,
      icon: Activity,
      accent: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
    },
    {
      label: 'Success Rate',
      value: `${stats?.successRate ?? 0}%`,
      icon: CheckCircle2,
      accent: 'text-violet-400 bg-violet-500/10 border-violet-500/20',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {card.label}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-white">{card.value}</p>
            </div>
            <div className={`h-11 w-11 rounded-xl border flex items-center justify-center ${card.accent}`}>
              <Icon className="h-5 w-5" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
