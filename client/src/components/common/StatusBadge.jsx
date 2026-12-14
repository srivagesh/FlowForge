export function StatusBadge({ status }) {
  const styles = {
    active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    inactive: 'bg-slate-700/40 text-slate-400 border-slate-600/40',
    queued: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    running: 'bg-sky-500/15 text-sky-300 border-sky-500/30 animate-pulse',
    success: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    failed: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    skipped: 'bg-slate-800 text-slate-400 border-slate-700',
    pending: 'bg-slate-800 text-slate-400 border-slate-700',
  };

  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        styles[status] || styles.inactive
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
